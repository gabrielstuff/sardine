// Measure submission and transfer separately. Use fresh pixel inputs for every run.
import { strict as assert } from "node:assert";
import { mkdir, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { submit, download } from "./client.mjs";

await mkdir("out", { recursive: true });
const run = crypto.randomUUID().slice(0, 8);
const base = Array.from({ length: 6 }, (_, i) => ({
	label: "CUT 0" + (i + 1) + "   /   " + run,
	title: ["Current", "Shoal", "Echo", "Foam", "Tide", "Wave"][i],
	frames: 90,
	motion: 90,
	palette: ["coral", "paper", "abyss"][i % 3],
}));
function timeline(seconds) {
	return Array.from({ length: Math.ceil(seconds / 3) }, (_, i) => ({
		...base[i % 6],
		frames: Math.min(90, seconds * 30 - i * 90),
	}));
}
const results = [];
async function measure(name, shots, expected) {
	const start = performance.now();
	const movie = await submit({ shots });
	const ready = performance.now();
	assert.equal(movie.rendered, expected);
	const file = "out/" + name + ".mp4";
	await download(movie, file);
	const received = performance.now();
	assert.equal((await stat(file)).size, movie.bytes);
	const probe = JSON.parse(
		execFileSync("ffprobe", [
			"-v",
			"error",
			"-show_entries",
			"stream=duration,nb_frames",
			"-of",
			"json",
			file,
		]),
	).streams[0];
	assert.equal(Number(probe.duration) * 30, movie.frames);
	assert.equal(Number(probe.nb_frames), movie.samples);
	results.push({
		name,
		seconds: movie.frames / 30,
		encoded: expected,
		msToPath: Math.round(ready - start),
		msDownload: Math.round(received - ready),
		bytes: movie.bytes,
		indexBytes: movie.indexBytes,
	});
	return movie;
}

const shots = timeline(420);
const first = await measure("fresh", shots, 6);
for (const seconds of [25, 120, 420]) {
	const current = await measure("reuse-" + seconds, timeline(seconds), 0);
	if (seconds === 420) {
		assert.equal(first.path, current.path);
	}
}
const changed = shots.slice();
changed[67] = { ...changed[67], title: "New tide" };
await measure("changed", changed, 1);
await measure("reordered", changed.reverse(), 0);
if (process.argv.includes("--unique")) {
	const unique = shots.map((s, i) => ({ ...s, label: run + " / " + String(i + 1) }));
	await measure("unique", unique, 140);
	await measure("unique-reversed", unique.reverse(), 0);
}
process.stdout.write(JSON.stringify(results, null, 2) + "\n");
