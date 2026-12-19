import {
	AudioBufferSource,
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
export async function encodeFrames({ canvas, frames, filmId, draw, audio: data }, onProgress) {
	const started = performance.now();
	const { width } = canvas;
	const output = new Output({
		format: new Mp4OutputFormat({ fastStart: "in-memory" }),
		target: new BufferTarget(),
	});
	const video = new CanvasSource(canvas, {
		codec: "avc",
		quality: new Quality("high"),
		keyFrameInterval: keyframeSeconds,
	});
	const sound = new AudioBufferSource({ codec: "aac", quality: new Quality("high") });
	output.addVideoTrack(video, { frameRate: fps });
	output.addAudioTrack(sound);
	await output.start();

	const buffer = new AudioBuffer({ length: data.length, sampleRate, numberOfChannels: 1 });
	buffer.copyToChannel(data, 0);
	await sound.add(buffer);
	sound.close();
	for (let frameIndex = 0; frameIndex < frames; frameIndex++) {
		draw(frameIndex);
		await video.add(frameIndex / fps, 1 / fps);
		if (frameIndex % 6 === 0) {
			onProgress(frameIndex);
		}
	}
	video.close();
	await output.finalize();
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
