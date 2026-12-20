import { cloudStats, analytics } from "./metrics.ts";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { sceneIds } from "./domain/render-settings.ts";
import { labInstances, defaultInstance } from "./domain/instances.ts";
import { containerCost, prices } from "./domain/container-cost.ts";

const {
	CLOUDFLARE_API_TOKEN: token,
	CLOUDFLARE_ACCOUNT_ID: account,
	SARDINE_APPLICATION_ID: application,
} = process.env;
// The cf CLI omits UUID separators. GraphQL matches the canonical ID only.
const app = application?.replace(
	/^([a-f0-9]{8})([a-f0-9]{4})([a-f0-9]{4})([a-f0-9]{4})([a-f0-9]{12})$/i,
	"$1-$2-$3-$4-$5",
);
if (!token || !account || !app) {
	throw new Error("Provide an Analytics Read token, account ID and Container application ID");
}
const folder = process.argv[2] || "out/" + labInstances[defaultInstance];
const reports = await Promise.all(
	sceneIds.map(async (id) =>
		cloudStats.parse(JSON.parse(await readFile(folder + "/" + id + ".json", "utf8"))),
	),
);
const start = new Date(Math.min(...reports.map((r) => Date.parse(r.startedAt))) - 7000)
	.toISOString()
	.replace(/\.\d+Z$/, "Z");
const end = new Date(
	Math.max(...reports.map((r) => Date.parse(r.startedAt) + r.downloadedMs)) + 8000,
)
	.toISOString()
	.replace(/\.\d+Z$/, "Z");
const query = `query Costs($account: String!, $app: String!, $start: Time!, $end: Time!) {
 viewer { accounts(filter: { accountTag: $account }) {
 containersUsageAdaptiveGroups(limit:100,filter:{applicationId:$app,datetime_geq:$start,datetime_lt:$end}){
 dimensions { film: label(name:"film") tier: label(name:"tier") sample: label(name:"sample") placementId }
 sum { cpuTimeSec allocatedMemory allocatedDisk txBytes }
 }
 } }
}`;
const response = await fetch("https://api.cloudflare.com/client/v4/graphql", {
	method: "POST",
	headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
	body: JSON.stringify({ query, variables: { account, app, start, end } }),
});
const result = analytics.parse(await response.json());
if (result.errors?.length) {
	throw new Error(result.errors[0].message);
}
assert.ok(result.data);
const rows = result.data.viewer.accounts[0].containersUsageAdaptiveGroups;
const costs = [];
for (const report of reports) {
	assert.ok(report.sample && report.runtime, "Missing sample ID or instance type");
	const matching = rows.filter(
		(r) =>
			r.dimensions.film === report.film &&
			r.dimensions.tier === report.runtime &&
			r.dimensions.sample === report.sample,
	);
	if (matching.length === 0) {
		continue;
	}
	assert.equal(matching.length, 1, "More than one placement. Run a fresh isolated series.");
	const { cpuTimeSec, allocatedMemory, allocatedDisk, txBytes } = matching[0].sum;
	assert.ok(cpuTimeSec > 0 && allocatedMemory > 0 && allocatedDisk > 0);
	// Counters can arrive in batches. A row can exist before its last samples.
	if (
		txBytes < report.bytes ||
		cpuTimeSec < (report.cgroupCpuSec ?? report.nodeCpuSec + report.ffmpegCpuSec) * 0.95
	) {
		continue;
	}
	const { gibSeconds, gbSeconds, grossUsd } = containerCost(matching[0].sum);
	costs.push({
		film: report.film,
		sample: report.sample,
		cpuTimeSec,
		allocatedMemory,
		allocatedDisk,
		txBytes,
		gibSeconds,
		gbSeconds,
		grossUsd,
	});
}
process.stdout.write(JSON.stringify({ start, end, rows: rows.length, costs }, null, 2) + "\n");
if (costs.length !== reports.length) {
	throw new Error("Incomplete provider counters. Repeat this query later without rendering again.");
}
await writeFile(
	folder + "/usage.json",
	JSON.stringify({ start, end, prices, costs }, null, 2) + "\n",
);
