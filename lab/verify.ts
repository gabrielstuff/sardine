import { probeMovie } from "../scripts/probe.ts";
import { renderStats } from "./metrics.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createCanvas } from "../agent/engine/canvas.ts";
import { films, paint, seconds, frames, fps, sampleRate } from "./films.ts";

import { defaultResolution } from "./domain/render-settings.ts";
const { width, height } = defaultResolution;
const folders = process.argv.slice(2);
if (!folders.length) {
	folders.push("out/native");
}
for (const folder of folders) {
	for (const film of films) {
		const path = folder + "/" + film.id + ".mp4";
		const stats = renderStats.parse(
			JSON.parse(await readFile(folder + "/" + film.id + ".json", "utf8")),
		);
		const probe = probeMovie(path);
		const video = probe.streams.find((s: { codec_type: string }) => s.codec_type === "video"),
			audio = probe.streams.find((s: { codec_type: string }) => s.codec_type === "audio");
		assert.equal(stats.film, film.id);
		assert.equal(stats.bytes, Number(probe.format.size));
		assert.ok(video && audio);
		assert.equal(video.codec_name, "h264");
		assert.equal(video.width, width);
		assert.equal(video.height, height);
		assert.equal(Number(video.nb_frames), frames);
		assert.equal(video.avg_frame_rate, fps + "/1");
		assert.equal(Number(video.duration), seconds);
		assert.equal(audio.codec_name, "aac");
		assert.equal(Number(audio.sample_rate), sampleRate);
		assert.ok(Math.abs(Number(audio.duration) - seconds) < 1 / fps);
		assert.equal(Number(audio.start_time), 0);
		assert.equal(Number(video.start_time), 0);
		const decode = (...args: Array<string>) =>
			execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-xerror", "-i", path, ...args, "-"], {
				maxBuffer: Math.max(frames * 72 * 128 * 3, Math.ceil(seconds + 1) * sampleRate * 2),
			});
		const rgb = decode(
			"-an",
			"-vf",
			"scale=72:128:flags=area",
			"-pix_fmt",
			"rgb24",
			"-f",
			"rawvideo",
		);
		const size = 72 * 128 * 3;
		assert.equal(rgb.length, frames * size);
		const reference = createCanvas(width, height),
			tiny = createCanvas(72, 128);
		const c = tiny.getContext("2d");
		c.imageSmoothingQuality = "high";
		let worst = 0;
		for (const fraction of [0.067, 0.21, 0.324, 0.448, 0.576, 0.692, 0.84, 0.962]) {
			const n = Math.floor(frames * fraction);
			paint(reference, film, n);
			c.drawImage(reference, 0, 0, 72, 128);
			const pixels = tiny.data();
			let error = 0;
			for (let i = 0; i < size; i++) {
				error += Math.abs(rgb[n * size + i] - pixels[i + Math.floor(i / 3)]);
			}
			worst = Math.max(worst, error / size);
		}
		assert.ok(worst < 24, "Different picture in " + path + " (" + worst + ")");
		const samples = decode("-vn", "-ac", "1", "-f", "s16le");
		let sum = 0;
		for (let i = 0; i < samples.length; i += 2) {
			sum += (samples.readInt16LE(i) / 32_768) ** 2;
		}
		const rms = Math.sqrt(sum / (samples.length / 2));
		assert.ok(rms > 0.018 && rms < 0.6);
		process.stdout.write(
			JSON.stringify({
				path,
				frames: rgb.length / size,
				maxFrameMae: +worst.toFixed(2),
				rms: +rms.toFixed(3),
				audioSeconds: audio.duration,
			}) + "\n",
		);
	}
}
