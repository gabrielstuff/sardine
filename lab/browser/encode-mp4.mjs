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
import { paint, score, frames, fps, sampleRate } from "../films.mjs";
import { keyframeSeconds } from "../domain/render-settings.mjs";
export async function encodeMp4(film, { width, height }, onProgress) {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	return encodeFrames(
		{
			canvas,
			frames,
			filmId: film.id,
			draw: (index) => paint(canvas, film, index),
			audio: score(film),
		},
		onProgress,
	);
}
export async function encodeFrames(
	{ canvas, frames, filmId, draw, audio: data },
	onProgress,
	signal,
) {
	const started = performance.now();
	const { width, height } = canvas;
	signal?.throwIfAborted();
	const quality = new Quality("high");
	if (!(await canEncodeVideo("avc", { width, height, frameRate: fps, quality }))) {
		throw Error(
			"H.264 is unavailable at " +
				width +
				" × " +
				height +
				". Try a smaller size or desktop Chrome.",
		);
	}
	if (data && !(await canEncodeAudio("aac", { sampleRate, numberOfChannels: 1, quality }))) {
		throw Error("AAC is unavailable. Switch off the soundtrack or use desktop Chrome.");
	}
	signal?.throwIfAborted();
	const output = new Output({
		format: new Mp4OutputFormat({ fastStart: "in-memory" }),
		target: new BufferTarget(),
	});
	const video = new CanvasSource(canvas, {
		codec: "avc",
		quality,
		keyFrameInterval: keyframeSeconds,
	});
	const sound = data ? new AudioBufferSource({ codec: "aac", quality }) : null;
	output.addVideoTrack(video, { frameRate: fps });
	if (sound) {
		output.addAudioTrack(sound);
	}
	try {
		await output.start();
		if (sound) {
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
