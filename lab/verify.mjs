import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createCanvas } from "@napi-rs/canvas";
import { films, paint, seconds, frames, fps, sampleRate } from "./films.mjs";

const folders = process.argv.slice(2);
if (!folders.length) {
	folders.push("out/native");
}
for (const folder of folders) {
	for (const film of films) {
		const path = folder + "/" + film.id + ".mp4";
		const stats = JSON.parse(await readFile(folder + "/" + film.id + ".json"));
		const probe = JSON.parse(
			execFileSync("ffprobe", [
				"-v",
				"error",
				"-show_streams",
				"-show_format",
				"-of",
				"json",
				path,
			]),
		);
		const video = probe.streams.find((s) => s.codec_type === "video"),
			audio = probe.streams.find((s) => s.codec_type === "audio");
		assert.equal(stats.film, film.id);
		assert.equal(stats.bytes, Number(probe.format.size));
		assert.equal(video.codec_name, "h264");
		assert.equal(video.width, 1080);
		assert.equal(video.height, 1920);
		assert.equal(Number(video.nb_frames), frames);
		assert.equal(video.avg_frame_rate, fps + "/1");
		assert.equal(Number(video.duration), seconds);
		assert.equal(audio.codec_name, "aac");
		assert.equal(Number(audio.sample_rate), sampleRate);
		assert.ok(Math.abs(Number(audio.duration) - seconds) < 1 / fps);
		assert.equal(Number(audio.start_time), 0);
		assert.equal(Number(video.start_time), 0);
		const decode = (...args) =>
			execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-xerror", "-i", path, ...args, "-"], {
				maxBuffer: 12 * 1024 * 1024,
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
		const reference = createCanvas(1080, 1920),
			tiny = createCanvas(72, 128);
		const c = tiny.getContext("2d");
		c.imageSmoothingQuality = "high";
		let worst = 0;
		for (const n of [24, 75, 116, 161, 207, 249, 302, 346]) {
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
