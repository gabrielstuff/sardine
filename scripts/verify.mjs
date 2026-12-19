import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { api, importFile, submit, download } from "./client.mjs";

await mkdir("out", { recursive: true });
const ffmpeg = (...args) =>
	execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-xerror", "-y", ...args]);
ffmpeg("-f", "lavfi", "-i", "testsrc2=s=640x480:r=24:d=2", "-c:v", "libx264", "out/clip.mp4");
ffmpeg("-f", "lavfi", "-i", "sine=frequency=440:duration=8", "out/track.wav");
const video = await importFile("video", "out/clip.mp4");
const audio = await importFile("audio", "out/track.wav");
const id = crypto.randomUUID().slice(0, 8);
const intro = { title: "One school", label: id, frames: 31 };
const clip = { asset: video.id, frames: 60 };
const shots = [
	intro,
	clip,
	{ ...intro, frames: 29 },
	{ ...clip, frames: 11 },
	{ ...intro, frames: 79 },
];
const requests = await Promise.all([
	submit({ shots, audio: audio.id }),
	submit({ shots, audio: audio.id }),
]);
assert.equal(requests[0].rendered + requests[1].rendered, 1);
const [movie] = requests;
assert.equal(movie.path, requests[1].path);
assert.equal(movie.samples, 74);
assert.equal(movie.frames, 210);
const file = "out/av.mp4";
await download(movie, file);
const data = await readFile(file);
assert.equal(data.length, movie.bytes);
const info = JSON.parse(
	execFileSync("ffprobe", [
		"-v",
		"error",
		"-show_entries",
		"stream=codec_name,start_time,duration",
		"-of",
		"json",
		file,
	]),
);
assert.deepEqual(
	info.streams.map((s) => [s.codec_name, Number(s.start_time), Number(s.duration)]),
	[
		["h264", 0, 7],
		["aac", 0, 7],
	],
);
for (const [start, end] of [
	[0, 0],
	[90, 640],
	[1000, 25_000],
	[150_000, 170_000],
	[movie.bytes - 48, movie.bytes - 1],
]) {
	const response = await api(movie.path, null, { Range: `bytes=${start}-${end}` });
	assert.equal(response.status, 206);
	assert.deepEqual(Buffer.from(await response.arrayBuffer()), data.subarray(start, end + 1));
}
const hashes = ffmpeg("-i", file, "-an", "-vf", "fps=30", "-f", "framemd5", "-")
	.toString()
	.trim()
	.split("\n")
	.filter((l) => !l.startsWith("#"))
	.map((l) => l.split(",").at(-1));
assert.equal(hashes.length, 210);
assert.equal(
	new Set([...hashes.slice(0, 31), ...hashes.slice(91, 120), ...hashes.slice(131)]).size,
	1,
);
assert.deepEqual(hashes.slice(31, 42), hashes.slice(120, 131));
assert.notEqual(hashes[30], hashes[31]);
assert.notEqual(hashes[90], hashes[91]);
// Identical audio through completely different cut patterns.
const uncut = await submit({ audio: audio.id, shots: [{ ...intro, frames: 210 }] });
await download(uncut, "out/uncut.mp4");
const pcm = (source) => ffmpeg("-i", source, "-vn", "-f", "hash", "-").toString();
assert.equal(pcm(file), pcm("out/uncut.mp4"));
process.stdout.write(
	"Verified 210 video positions, AAC continuity, HTTP ranges and concurrent reuse.\n",
);
