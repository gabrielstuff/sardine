import { renderStats, usageReport } from "./metrics.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { sceneIds, frames, fps } from "./domain/render-settings.ts";
import { labInstances } from "./domain/instances.ts";
import { containerCost } from "./domain/container-cost.ts";

const rows = [];
const hashes = new Map<string, { file: string; sha256: string }>();
const decodedAudio = (file: string) =>
	execFileSync("ffmpeg", ["-v", "error", "-xerror", "-i", file, "-vn", "-f", "hash", "-"], {
		encoding: "utf8",
	});
function compare(source: string, other: string) {
	assert.equal(decodedAudio(source), decodedAudio(other), "Audio mismatch");
	const diff = execFileSync(
		"ffmpeg",
		[
			"-v",
			"error",
			"-xerror",
			"-i",
			source,
			"-i",
			other,
			"-filter_complex",
			"[0:v][1:v]blend=all_mode=difference,signalstats,metadata=print:file=-",
			"-an",
			"-f",
			"null",
			"-",
		],
		{ encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
	);
	const peaks = diff
		.split(/^frame:/m)
		.slice(1)
		.map((block) => {
			const channels = Array.from(block.matchAll(/signalstats\.[YUV]MAX=(\d+)/g), (m) =>
				Number(m[1]),
			);
			assert.equal(channels.length, 3);
			return Math.max(...channels);
		});
	assert.equal(peaks.length, frames);
	return { changedFrames: peaks.filter((n) => n > 0).length, maxChannelDelta: Math.max(...peaks) };
}
for (const [folder, backend] of [
	["hosted", "browser"],
	["native", "local"],
	...Object.entries(labInstances).map(([instance, folder]) => [folder, instance]),
]) {
	const dir = "out/" + folder + "/";
	const cloud = Object.hasOwn(labInstances, backend);
	const usage = cloud
		? usageReport.parse(JSON.parse(await readFile(dir + "usage.json", "utf8")))
		: null;
	for (const id of sceneIds) {
		const stats = renderStats.parse(JSON.parse(await readFile(dir + id + ".json", "utf8")));
		const file = await readFile(dir + id + ".mp4");
		assert.equal(stats.film, id);
		assert.equal(stats.bytes, file.length);
		assert.equal(stats.frames, frames);
		assert.equal(stats.fps, fps);
		const sha256 = createHash("sha256").update(file).digest("hex");
		const meter = usage?.costs.find((c: { film: string }) => c.film === id);
		let comparison: Record<keyof ReturnType<typeof compare>, number | null> = {
			changedFrames: null,
			maxChannelDelta: null,
		};
		if (cloud) {
			assert.equal(stats.runtime, backend);
			assert.equal(stats.shutdown, "clean");
			assert.ok(usage && meter && meter.grossUsd > 0, "Missing charge");
			assert.equal(meter.sample, stats.sample, "Stale usage report");
			const { grossUsd: priced } = containerCost(meter, usage.prices);
			assert.ok(Math.abs(priced - meter.grossUsd) < 1e-10);
			const reference = hashes.get(id);
			if (reference) {
				comparison =
					sha256 === reference.sha256
						? { changedFrames: 0, maxChannelDelta: 0 }
						: compare(reference.file, dir + id + ".mp4");
				if (comparison.changedFrames) {
					process.stderr.write(id + " " + JSON.stringify(comparison) + "\n");
				}
			} else {
				hashes.set(id, { sha256, file: dir + id + ".mp4" });
			}
		}
		rows.push({
			id,
			backend,
			startedAt: stats.startedAt ?? null,
			renderMs: stats.elapsedMs,
			startupMs: stats.readyMs ?? null,
			boxMs: stats.boxMs ?? null,
			downloadedMs: stats.downloadedMs ?? null,
			bytes: stats.bytes,
			cpuSeconds: meter?.cpuTimeSec ?? null,
			memoryByteSeconds: meter?.allocatedMemory ?? null,
			diskByteSeconds: meter?.allocatedDisk ?? null,
			computeUsd: meter?.grossUsd ?? 0,
			...comparison,
			sha256,
		});
	}
}
const csv =
	[Object.keys(rows[0]), ...rows.map((row) => Object.values(row))]
		.map((values) => values.join(","))
		.join("\n") + "\n";
await writeFile("out/results.csv", csv);
await writeFile("out/results.json", JSON.stringify(rows, null, 2) + "\n");
for (const backend of Object.keys(labInstances)) {
	const set = rows.filter((row) => row.backend === backend);
	const sum = (
		key:
			| "renderMs"
			| "downloadedMs"
			| "computeUsd"
			| "cpuSeconds"
			| "memoryByteSeconds"
			| "diskByteSeconds",
	) => set.reduce((s, r) => s + (r[key] ?? 0), 0);
	const { gibSeconds, gbSeconds } = containerCost({
		cpuTimeSec: sum("cpuSeconds"),
		allocatedMemory: sum("memoryByteSeconds"),
		allocatedDisk: sum("diskByteSeconds"),
	});
	process.stdout.write(
		JSON.stringify({
			backend,
			renderMs: sum("renderMs"),
			downloadedMs: sum("downloadedMs"),
			usd: sum("computeUsd"),
			cpuSeconds: sum("cpuSeconds"),
			gibSeconds,
			gbSeconds,
		}) + "\n",
	);
}
