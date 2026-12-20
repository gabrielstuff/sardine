import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { artist, width, height } from "./art.ts";
import { score } from "./score.ts";
import { subtitleText } from "./studio.ts";
import type { Cue, Cut } from "./studio.ts";
import { fps, sampleRate } from "../../lab/domain/studio.ts";
const here = import.meta.dirname;
const renderer = resolve(here, "../../renderer");
const blockFrames = fps * 2,
	frameCount = 18 * fps;
const story = z.object({
	videos: z
		.array(z.object({ id: z.string(), label: z.string(), seconds: z.number().positive() }))
		.length(10)
		.refine(
			(videos) => videos.filter((v) => v.seconds > 100).length === 2,
			"Expected two videos longer than 100 seconds",
		),
	captions: z
		.array(
			z.object({
				start: z.number().int().min(0).lt(frameCount),
				text: z
					.string()
					.min(1)
					.max(38)
					.regex(/^[^\p{C}]+$/u)
					.refine((s) => !!s.trim()),
			}),
		)
		.refine(
			(cues) => cues.every((c, i) => !i || c.start > cues[i - 1].start),
			"Caption starts must increase",
		),
});
type Block = number | "music";
async function encode(
	source: string,
	block: Block,
	draw: ReturnType<typeof artist>,
	cues: Array<Cue | undefined>,
) {
	const output = ["-write_btrt", "0", source];
	const flags = ["-v", "error", "-nostdin", "-y"];
	if (block === "music") {
		execFileSync(
			"ffmpeg",
			[
				...flags,
				"-f",
				"s16le",
				"-ar",
				String(sampleRate),
				"-ac",
				"1",
				"-i",
				"pipe:0",
				"-ac",
				"2",
				"-c:a",
				"aac",
				"-b:a",
				"128k",
				...output,
			],
			{ input: score() },
		);
		return;
	}
	const ffmpeg = spawn(
		"ffmpeg",
		[
			...flags,
			"-f",
			"rawvideo",
			"-pixel_format",
			"rgba",
			"-video_size",
			width + "x" + height,
			"-framerate",
			String(fps),
			"-i",
			"pipe:0",
			"-pix_fmt",
			"yuv420p",
			"-c:v",
			"libx264",
			"-threads",
			"3",
			"-preset",
			"veryfast",
			"-crf",
			"17",
			"-g",
			String(blockFrames),
			"-bf",
			"0",
			"-sc_threshold",
			"0",
			...output,
		],
		{ stdio: ["pipe", "ignore", "inherit"] },
	);
	const start = block * blockFrames;
	function* frames() {
		for (const [i, cue] of cues.entries()) {
			yield draw(start + i, cue);
		}
	}
	const [exit] = await Promise.all([once(ffmpeg, "close"), pipeline(frames(), ffmpeg.stdin)]);
	if (exit[0] !== 0) {
		throw new Error("Video encoding failed");
	}
}
async function render(cut: Cut, output: string, sidecar: boolean, studio: boolean) {
	const started = performance.now();
	const cache = join(dirname(output), "shorts-cache");
	await mkdir(cache, { recursive: true });
	execFileSync("cargo", ["build", "--locked", "--release", "--bin", "sardine-renderer"], {
		cwd: renderer,
		stdio: ["ignore", "ignore", "inherit"],
	});
	const binary = join(
		renderer,
		"target/release/sardine-renderer" + (process.platform === "win32" ? ".exe" : ""),
	);
	const common = createHash("sha256")
		.update(readFileSync(import.meta.filename))
		.update(readFileSync(binary))
		.update(execFileSync("ffmpeg", ["-version"]));
	const graphics = common.copy().update(JSON.stringify(cut.videos));
	for (const name of [
		"art.ts",
		"../../agent/engine/canvas.ts",
		"../../lab/domain/drawing.ts",
		"../../package-lock.json",
	]) {
		graphics.update(readFileSync(join(here, name)));
	}
	const music = common
		.copy()
		.update(readFileSync(join(here, "score.ts")))
		.update(readFileSync(join(here, "../../lab/domain/music.ts")));
	const draw = artist(cut.videos);
	const paths: Array<string> = [],
		encoded: Array<Block> = [];
	const blocks: Array<Block> = Array.from({ length: frameCount / blockFrames }, (_, i) => i);
	blocks.push("music");
	for (const block of blocks) {
		const cues =
			typeof block === "number"
				? Array.from({ length: blockFrames }, (_, i) =>
						sidecar ? undefined : cut.captions.findLast((c) => c.start <= block * blockFrames + i),
					)
				: [];
		const hash = block === "music" ? music : graphics.copy().update(JSON.stringify([block, cues]));
		const path = join(cache, hash.digest("hex"));
		if (!existsSync(path)) {
			const temporary = await mkdtemp(join(cache, "render-"));
			try {
				const source = join(temporary, "source.mp4");
				await encode(source, block, draw, cues);
				const asset = execFileSync(
					binary,
					["package", block === "music" ? "audio" : "video", String(blockFrames), source],
					{ maxBuffer: 32 * 1024 * 1024 },
				);
				const staged = join(temporary, "asset");
				await writeFile(staged, asset);
				await rename(staged, path);
				encoded.push(block);
			} finally {
				await rm(temporary, { recursive: true, force: true });
			}
		}
		paths.push(path);
	}
	execFileSync(
		process.execPath,
		[join(here, "join.ts"), output, String(fps), String(sampleRate), String(frameCount), ...paths],
		{ input: studio ? JSON.stringify(cut) : "" },
	);
	if (sidecar) {
		await writeFile(output.slice(0, -4) + ".vtt", subtitleText(cut.captions));
	}
	process.stdout.write(
		JSON.stringify({ encoded, elapsedSeconds: (performance.now() - started) / 1000 }) + "\n",
	);
}
const { values } = parseArgs({
	options: {
		cut: { type: "string", default: join(here, "cut.json") },
		output: { type: "string" },
		studio: { type: "boolean", default: false },
		sidecar: { type: "boolean", default: false },
	},
});
const clean = values.sidecar || values.studio;
const output = values.output ?? (clean ? "out/clean.mp4" : "out/ten-shorts.mp4");
if (!output.toLowerCase().endsWith(".mp4")) {
	throw new Error("Output must end in .mp4");
}
await render(
	story.parse(JSON.parse(readFileSync(values.cut, "utf8"))),
	output,
	clean,
	values.studio,
);
