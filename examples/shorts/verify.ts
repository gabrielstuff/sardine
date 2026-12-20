import { probeMovie } from "../../scripts/probe.ts";
import { z } from "zod";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import sample from "./cut.json" with { type: "json" };
const ffmpeg = (path: string, ...args: Array<string>) =>
	execFileSync("ffmpeg", ["-v", "error", "-xerror", "-i", path, ...args, "-"], {
		encoding: "utf8",
	});
const frames = (path: string) =>
	ffmpeg(path, "-an", "-f", "framemd5")
		.trim()
		.split("\n")
		.filter((s) => !s.startsWith("#"));
const audio = (path: string) => ffmpeg(path, "-vn", "-f", "hash");
function pair(original: string, edit: string) {
	const before = frames(original),
		after = frames(edit);
	assert.equal(before.length, 540);
	assert.equal(after.length, before.length);
	assert.deepEqual(
		before.flatMap((s, i) => (s === after[i] ? [] : [i])),
		Array.from({ length: 60 }, (_, i) => 240 + i),
	);
	assert.equal(audio(original), audio(edit));
	process.stdout.write(
		"Verified caption five changed frames 240–299 only. Decoded sound matches.\n",
	);
}
const vtt = (path: string) => readFileSync(path.slice(0, -4) + ".vtt", "utf8");
function check(directory: string) {
	const file = join(directory, "cut.json");
	const cut = structuredClone(sample);
	const all = Array.from({ length: 9 }, (_, i) => i);
	function run(name: string, expected: Array<string | number>, sidecar = false) {
		writeFileSync(file, JSON.stringify(cut));
		const path = join(directory, name + ".mp4");
		const report = z
			.object({ encoded: z.array(z.union([z.string(), z.number()])) })
			.passthrough()
			.parse(
				JSON.parse(
					execFileSync(
						process.execPath,
						[
							join(import.meta.dirname, "render.ts"),
							"--cut",
							file,
							"--output",
							path,
							...(sidecar ? ["--sidecar"] : []),
						],
						{ encoding: "utf8" },
					),
				),
			);
		process.stdout.write(name + " " + JSON.stringify(report) + "\n");
		assert.deepEqual(report.encoded, expected);
		return path;
	}
	const original = run("first", [...all, "music"]);
	const { streams } = probeMovie(original);
	assert.equal(streams.length, 2);
	assert.equal(streams[0].codec_name, "h264");
	assert.equal(streams[1].codec_name, "aac");
	assert.equal(streams[0].width, 720);
	assert.equal(streams[0].height, 1280);
	for (const stream of streams) {
		assert.equal(Number(stream.duration), 18);
		assert.equal(Number(stream.start_time), 0);
	}
	assert.ok(readFileSync(original).equals(readFileSync(run("repeat", []))));
	const sound = audio(original);
	cut.captions[4].text = "Only two exceed 100 seconds.";
	const edit = run("edit", [4]);
	pair(original, edit);
	cut.captions[1].text = "How long are the two giants?";
	const cross = run("cross", [0, 1, 2]);
	const before = frames(edit),
		after = frames(cross);
	assert.notEqual(before[119], after[119]);
	assert.notEqual(before[120], after[120]);
	assert.deepEqual(before.slice(180), after.slice(180));
	assert.equal(audio(cross), sound);
	const clean = run("clean", all, true);
	cut.captions[1].text = "A < B & C";
	const other = run("subtitle", [], true);
	assert.ok(readFileSync(clean).equals(readFileSync(other)));
	assert.equal(audio(clean), sound);
	assert.notEqual(vtt(clean), vtt(other));
	assert.ok(vtt(other).includes("00:00:01.900 --> 00:00:04.233\nA &lt; B &amp; C"));
	process.stdout.write(
		"Verified 540 frames, sound, cross-scene edits and identical subtitle-only MP4s.\n",
	);
}
const [, , mode, original, edit] = process.argv;
if (mode === "--browser" && original && edit) {
	pair(original, edit);
} else {
	if (mode) {
		throw new Error("Usage: verify.ts [--browser ORIGINAL EDIT]");
	}
	const directory = mkdtempSync(join(tmpdir(), "sardine-check-"));
	try {
		check(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}
