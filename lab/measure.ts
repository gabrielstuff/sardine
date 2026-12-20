import { renderStats } from "./metrics.ts";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { sceneIds, frames } from "./domain/render-settings.ts";
import { isLabInstance, defaultInstance, labInstances, batchSize } from "./domain/instances.ts";

assert.ok(process.env.SARDINE_BENCH_URL);
const origin = new URL(process.env.SARDINE_BENCH_URL);
if (origin.protocol !== "https:" || !process.env.TOKEN) {
	throw new Error("Provide an HTTPS SARDINE_BENCH_URL and TOKEN");
}
const runtime = process.env.SARDINE_SIZE ?? defaultInstance;
assert.ok(isLabInstance(runtime), "Unknown Container size");
const headers = { Authorization: "Bearer " + process.env.TOKEN, "x-instance": runtime };
const output = "out/" + labInstances[runtime];
await mkdir(output, { recursive: true });
const subset = process.argv.slice(2);
const picks = subset.length ? subset : sceneIds;
assert.ok(
	picks.length > 0 &&
		picks.every((id) => sceneIds.includes(id)) &&
		new Set(picks).size === picks.length,
);
const denied = await fetch(new URL("/" + picks[0], origin), { method: "POST", redirect: "error" });
assert.equal(denied.status, 401);
const unknown = await fetch(new URL("/invalid/scene", origin), {
	method: "POST",
	redirect: "error",
	headers,
});
assert.equal(unknown.status, 404);
async function measure(sceneId: string) {
	const startedAt = new Date().toISOString();
	const started = performance.now();
	const result = await fetch(new URL("/" + sceneId, origin), {
		method: "POST",
		headers,
		redirect: "error",
		signal: AbortSignal.timeout(190_000),
	});
	if (!result.ok) {
		throw new Error(
			sceneId + " status " + result.status + " " + (await result.text()).slice(0, 180),
		);
	}
	const data = new Uint8Array(await result.arrayBuffer());
	const stats = renderStats.parse(JSON.parse(result.headers.get("x-sardine") ?? ""));
	assert.equal(result.headers.get("x-instance"), runtime);
	const sample = result.headers.get("x-sample");
	assert.ok(sample, "Missing sample ID. Verify the deployment version.");
	assert.equal(stats.film, sceneId);
	assert.equal(stats.bytes, data.length);
	assert.equal(stats.frames, frames);
	const readyMs = Number(result.headers.get("x-start-ms")),
		boxMs = Number(result.headers.get("x-box-ms"));
	assert.ok(boxMs > 0 && readyMs >= 0);
	const report = {
		...stats,
		startedAt,
		sample,
		shutdown: result.headers.get("x-shutdown"),
		readyMs,
		boxMs,
		downloadedMs: Math.round(performance.now() - started),
		runtime,
	};
	await writeFile(output + "/" + sceneId + ".mp4", data);
	await writeFile(output + "/" + sceneId + ".json", JSON.stringify(report, null, 2) + "\n");
	process.stdout.write(JSON.stringify(report) + "\n");
}
for (let i = 0; i < picks.length; i += batchSize) {
	const results = await Promise.allSettled(picks.slice(i, i + batchSize).map(measure));
	for (const item of results) {
		if (item.status === "rejected") {
			throw item.reason;
		}
	}
}
