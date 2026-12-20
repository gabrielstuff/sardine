import type { Movie, Chunk } from "../domain/composition.ts";
import type { Photos } from "./photos.ts";
type ByteStream = Iterable<Uint8Array> | AsyncIterable<Uint8Array>;
import { studioScore } from "../../lab/domain/studio-score.ts";
import { createCanvas } from "./canvas.ts";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { limits, frameCount, sampleRate, timeline } from "../domain/composition.ts";
import { drawFrame, shotPhotos } from "./picture.ts";
import { rotaryAudio } from "./rotary/sound.ts";
import { midiFrequency } from "../../lab/domain/music.ts";

async function encode(argumentsList: Array<string>, source: ByteStream) {
	const process = spawn(
		"ffmpeg",
		["-nostdin", "-hide_banner", "-loglevel", "error", "-y", ...argumentsList],
		{ stdio: ["pipe", "ignore", "pipe"] },
	);
	let message = "";
	process.stderr.setEncoding("utf8").on("data", (chunk) => {
		message = (message + chunk).slice(-600);
	});
	const closed = once(process, "close");
	const timeout = setTimeout(() => process.kill("SIGKILL"), limits.timeoutSeconds * 1000);
	process.stdin.on("error", () => {});
	try {
		for await (const bytes of source) {
			if (!process.stdin.write(bytes)) {
				await Promise.race([
					once(process.stdin, "drain"),
					closed.then(() => {
						throw new Error("Encoder closed");
					}),
				]);
			}
		}
		process.stdin.end();
		if ((await closed)[0] !== 0) {
			throw new Error("Encoder failed " + message);
		}
	} finally {
		clearTimeout(timeout);
		if (process.exitCode === null) {
			process.kill();
		}
	}
}
async function temporary(work: (file: string, directory: string) => Promise<void>) {
	const directory = await mkdtemp(join(tmpdir(), "sardine-agent-"));
	try {
		const output = join(directory, "result");
		await work(output, directory);
		if ((await stat(output)).size > limits.maxOutputBytes) {
			throw new Error("Video exceeds the configured byte limit");
		}
		return await readFile(output);
	} finally {
		await rm(directory, { force: true, recursive: true });
	}
}
export async function encodeChunk({
	width,
	height,
	fps,
	part,
	photos,
}: Pick<Movie, "width" | "height" | "fps"> & { part: Chunk; photos?: Photos }) {
	const images = shotPhotos(part.visual.photoIds, photos);
	const canvas = createCanvas(width, height);
	async function* frames() {
		for (let index = part.from; index < part.from + part.count; index++) {
			drawFrame(canvas, part.visual, index, part.frames, fps, images);
			yield Buffer.from(canvas.data());
		}
	}
	// Every segment starts at an IDR. Repeated headers allow stream-copy assembly.
	return temporary((file) =>
		encode(
			[
				"-f",
				"rawvideo",
				"-pix_fmt",
				"rgba",
				"-video_size",
				width + "x" + height,
				"-framerate",
				String(fps),
				"-i",
				"pipe:0",
				"-an",
				"-c:v",
				"libx264",
				"-preset",
				"veryfast",
				"-threads",
				"2",
				"-crf",
				String(part.visual.rotary ? limits.crf.rotary : limits.crf.default),
				"-pix_fmt",
				"yuv420p",
				"-bf",
				"0",
				"-x264-params",
				"repeat-headers=1:scenecut=0",
				"-f",
				"h264",
				file,
			],
			frames(),
		),
	);
}
export function audioTrack(movie: Movie, voice?: Uint8Array) {
	const total = frameCount(movie) * (sampleRate / movie.fps);
	if (voice && voice.length > total * 2) {
		throw new Error("Narration exceeds composition duration");
	}
	const studioOnly = movie.shots.every((s) => s.studio);
	const samples = studioOnly ? studioScore(movie, frameCount(movie)) : new Float32Array(total);
	for (const { shot, start, frames } of studioOnly ? [] : timeline(movie)) {
		const offset = start * (sampleRate / movie.fps);
		const length = frames * (sampleRate / movie.fps);
		if (shot.rotary) {
			rotaryAudio(samples.subarray(offset, offset + length), sampleRate, shot.rotary, movie.music);
			continue;
		}
		const frequency = midiFrequency(shot.note ?? 50);
		for (let i = 0; i < length; i++) {
			const time = i / sampleRate;
			const beat = Math.floor(time * 2);
			const pitch = frequency * [1, 1.5, 2, 1.25][beat % 4];
			const envelope =
				Math.min(1, i / 300, (length - i) / 300, (i % (sampleRate / 2)) / 200) *
				Math.exp(-5 * (time % 0.5));
			samples[offset + i] =
				movie.music *
				0.48 *
				envelope *
				(Math.sin(time * 2 * Math.PI * pitch) + 0.39 * Math.sin(time * Math.PI * frequency));
		}
	}
	if (voice) {
		const data = new DataView(voice.buffer, voice.byteOffset, voice.byteLength);
		for (let i = 0; i < voice.length / 2; i++) {
			samples[i] = 0.22 * samples[i] + (0.85 * data.getInt16(i * 2, true)) / 32_768;
		}
	}
	return Buffer.from(samples.buffer);
}
export function assemble(movie: Movie, video: ByteStream, voice?: Uint8Array) {
	return temporary(async (file, directory) => {
		const audio = join(directory, "audio.f32");
		await writeFile(audio, audioTrack(movie, voice));
		await encode(
			[
				"-fflags",
				"+genpts",
				"-r",
				String(movie.fps),
				"-f",
				"h264",
				"-i",
				"pipe:0",
				"-f",
				"f32le",
				"-ar",
				String(sampleRate),
				"-ac",
				"1",
				"-i",
				audio,
				"-c:v",
				"copy",
				"-c:a",
				"aac",
				"-b:a",
				"128k",
				"-movflags",
				"+faststart",
				"-f",
				"mp4",
				file,
			],
			video,
		);
	});
}
