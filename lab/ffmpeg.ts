import type { Film } from "./domain/scene.ts";
// Trusted scene library only. Never run user-provided JavaScript in this process.
import { createCanvas } from "../agent/engine/canvas.ts";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { defaultResolution, keyframeFrames } from "./domain/render-settings.ts";
import { paint, score, frames, fps, sampleRate } from "./films.ts";

const { width, height } = defaultResolution;

function readCgroupCpuSeconds() {
	try {
		const raw = readFileSync("/sys/fs/cgroup/cpu.stat", "utf8");
		const usage = /^usage_usec (\d+)/m.exec(raw);
		if (usage) {
			return Number(usage[1]) / 1e6;
		}
	} catch {
		// Some hosts expose only process accounting.
	}
	return null;
}

async function encodeMp4(film: Film, dir: string) {
	const start = performance.now(),
		before = readCgroupCpuSeconds(),
		self = process.cpuUsage();
	const canvas = createCanvas(width, height);
	const file = join(dir, film.id + ".mp4");
	const raw = join(dir, "score.f32");
	await writeFile(raw, Buffer.from(score(film).buffer));
	const child = spawn(
		"ffmpeg",
		[
			"-nostdin",
			"-hide_banner",
			"-nostats",
			"-benchmark",
			"-y",
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgba",
			"-video_size",
			`${width}x${height}`,
			"-framerate",
			String(fps),
			"-i",
			"pipe:0",
			"-f",
			"f32le",
			"-ar",
			String(sampleRate),
			"-ac",
			"1",
			"-i",
			raw,
			"-vf",
			"format=yuv420p",
			"-c:v",
			"libx264",
			"-preset",
			"veryfast",
			"-crf",
			"18",
			"-threads",
			"2",
			"-g",
			String(keyframeFrames),
			"-movflags",
			"+faststart",
			"-c:a",
			"aac",
			"-b:a",
			"128k",
			file,
		],
		{ stdio: ["pipe", "ignore", "pipe"] },
	);
	let log = "";
	child.stderr.setEncoding("utf8").on("data", (chunk) => {
		log = (log + chunk).slice(-6000);
	});
	const exit = once(child, "close");
	// A failed encoder also closes its input. Report its actual exit below.
	child.stdin.on("error", () => {});
	try {
		for (let i = 0; i < frames; i++) {
			paint(canvas, film, i);
			// Copy the pixels before the next draw can mutate the native canvas.
			const bytes = Buffer.from(canvas.data());
			if (!child.stdin.write(bytes)) {
				await once(child.stdin, "drain");
			}
		}
		child.stdin.end();
		if ((await exit)[0] !== 0) {
			throw new Error(log);
		}
	} finally {
		if (child.exitCode === null) {
			child.kill();
		}
	}
	const after = readCgroupCpuSeconds(),
		used = process.cpuUsage(self);
	const bench = /utime=([\d.]+)s stime=([\d.]+)s/.exec(log);
	if (!bench) {
		throw new Error("Missing FFmpeg time");
	}
	const nodeCpuSec = (used.system + used.user) / 1e6;
	const ffmpegCpuSec = Number(bench[1]) + Number(bench[2]);
	const cgroupCpuSec = before === null || after === null ? null : after - before;
	const stats = {
		film: film.id,
		width,
		height,
		frames,
		fps,
		elapsedMs: Math.round(performance.now() - start),
		nodeCpuSec,
		ffmpegCpuSec,
		cgroupCpuSec,
	};
	const data = await readFile(file);
	return { data, stats: { ...stats, bytes: data.byteLength } };
}

export async function renderFilm(film: Film) {
	const tmp = await mkdtemp(join(tmpdir(), "sardine-"));
	try {
		return await encodeMp4(film, tmp);
	} finally {
		await rm(tmp, { recursive: true, force: true });
	}
}
