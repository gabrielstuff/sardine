import {
	AudioBufferSource,
	canEncodeVideo,
	canEncodeAudio,
	BufferTarget,
	CanvasSource,
	Mp4OutputFormat,
	Output,
	Quality,
} from "mediabunny";
import { fps, sampleRate, keyframeSeconds } from "../domain/render-settings.ts";
interface FrameSource {
	canvas: HTMLCanvasElement;
	frames: number;
	filmId: string;
	draw: (frame: number) => void;
	audio?: Float32Array<ArrayBuffer> | null;
}
export async function encodeFrames(
	{ canvas, frames, filmId, draw, audio: data }: FrameSource,
	onProgress: (index: number) => void,
	signal?: AbortSignal,
) {
	const started = performance.now();
	const { width, height } = canvas;
	signal?.throwIfAborted();
	const quality = new Quality("high");
	if (!(await canEncodeVideo("avc", { width, height, frameRate: fps, quality }))) {
		throw new Error(
			"H.264 is unavailable at " +
				width +
				" × " +
				height +
				". Try a smaller size or desktop Chrome.",
		);
	}
	if (data && !(await canEncodeAudio("aac", { sampleRate, numberOfChannels: 1, quality }))) {
		throw new Error("AAC is unavailable. Switch off the soundtrack or use desktop Chrome.");
	}
	signal?.throwIfAborted();
	const output = new Output({
		format: new Mp4OutputFormat({ fastStart: "in-memory" }),
		target: new BufferTarget(),
	});
	// Leave creation and modification times out of the MP4.
	output.setMetadataTags({ creationTime: null });
	const video = new CanvasSource(canvas, {
		codec: "avc",
		quality,
		keyFrameInterval: keyframeSeconds,
	});
	const sound = data ? new AudioBufferSource({ codec: "aac", quality }) : null;
	output.addVideoTrack(video, { frameRate: fps });
	if (sound && data) {
		output.addAudioTrack(sound);
	}
	try {
		await output.start();
		if (sound && data) {
			const buffer = new AudioBuffer({ length: data.length, sampleRate, numberOfChannels: 1 });
			buffer.copyToChannel(data, 0);
			await sound.add(buffer);
			sound.close();
		}
		for (let frameIndex = 0; frameIndex < frames; frameIndex++) {
			signal?.throwIfAborted();
			draw(frameIndex);
			await video.add(frameIndex / fps, 1 / fps);
			if (frameIndex % 6 === 0 || frameIndex === frames - 1) {
				onProgress(frameIndex);
			}
		}
		signal?.throwIfAborted();
		video.close();
		await output.finalize();
		signal?.throwIfAborted();
	} catch (error) {
		if (output.state === "started" || output.state === "pending") {
			await output.cancel();
		}
		throw error;
	}
	if (!output.target.buffer) {
		throw new Error("The video encoder returned no data.");
	}
	const blob = new Blob([output.target.buffer], { type: "video/mp4" });
	const report = {
		film: filmId,
		width,
		height: canvas.height,
		fps,
		frames,
		bytes: blob.size,
		elapsedMs: Math.round(performance.now() - started),
		runtime: "browser",
		cloudRenderUsd: 0,
	};
	return { blob, report };
}
