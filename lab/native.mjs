// Trusted scene library only. Never run user-provided JavaScript in this process.
import { createCanvas } from "@napi-rs/canvas";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { films, paint, score, frames, fps, sampleRate } from "./films.mjs";

function cpuClock() {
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

async function render(film, dir) {
	const start = performance.now(),
		before = cpuClock(),
		self = process.cpuUsage();
	const canvas = createCanvas(1080, 1920);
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
			"1080x1920",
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
			"60",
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
	const after = cpuClock(),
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
		width: 1080,
		height: 1920,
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

async function run(film) {
	const tmp = await mkdtemp(join(tmpdir(), "sardine-"));
	try {
		return await render(film, tmp);
	} finally {
		await rm(tmp, { recursive: true, force: true });
	}
}

if (process.argv[2] === "--listen") {
	let busy = false;
	async function handle(req, res) {
		if (req.url === "/ready") {
			res.end("ok");
			return;
		}
		const film = films.find((f) => req.url === "/" + f.id);
		if (!film || req.method !== "POST") {
			res.writeHead(404).end();
			return;
		}
		if (busy) {
			res.writeHead(409).end();
			return;
		}
		busy = true;
		try {
			const { stats, data } = await run(film);
			res
				.writeHead(200, {
					"content-type": "video/mp4",
					"content-length": data.length,
					"x-sardine": JSON.stringify(stats),
				})
				.end(data);
		} catch (error) {
			process.stderr.write(String(error) + "\n");
			res.writeHead(500).end("Encoding failed");
		} finally {
			busy = false;
		}
	}
	const server = createServer((req, res) => {
		handle(req, res).catch(() => res.destroy());
	}).listen(8080, "0.0.0.0");
	process.once("SIGTERM", () => {
		server.close();
	});
} else {
	await mkdir("out/native", { recursive: true });
	const picks = films.filter((f) => !process.argv[2] || process.argv[2] === f.id);
	if (!picks.length) {
		throw new Error("Unknown film");
	}
	for (const film of picks) {
		const { data, stats } = await run(film);
		await writeFile("out/native/" + film.id + ".mp4", data);
		await writeFile("out/native/" + film.id + ".json", JSON.stringify(stats));
		process.stdout.write(JSON.stringify(stats) + "\n");
	}
}
