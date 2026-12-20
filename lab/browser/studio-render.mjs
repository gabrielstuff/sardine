import { frameAt, pixelGrid } from "../domain/studio.mjs";
import { gradeCPU } from "../domain/pixel.mjs";
import { studioPainter } from "../domain/studio-painter.mjs";
import { openPixelShader } from "./pixel-shader.mjs";

function canvas(w, h) {
	const result = document.createElement("canvas");
	result.width = w;
	result.height = h;
	return result;
}
const paint = studioPainter(canvas);
export function createPreview(movie, images, maxSide = 1280) {
	return createRenderer(movie, images, "cpu", maxSide);
}
function createRenderer(movie, images, backend, maxSide) {
	const { width, height, fps } = movie;
	const preview = maxSide !== undefined;
	const pixel = movie.shots[0].studio.style === "pixel";
	const rotary =
		pixel && !images?.length && movie.shots.find((shot) => shot.studio.topic === "rotary");
	const grid = pixelGrid(width, height, rotary?.studio);
	const ratio = preview ? Math.min(1, maxSide / Math.max(width, height)) : 1;
	const source = pixel
		? canvas(grid.width, grid.height)
		: canvas(Math.round(width * ratio), Math.round(height * ratio));
	const context = source.getContext("2d", { willReadFrequently: pixel });
	/** @type {number} */
	const frames = movie.shots.reduce((n, shot) => n + Math.round(shot.seconds * fps), 0);
	let gpu,
		output = source;
	if (pixel && backend !== "cpu" && !preview) {
		try {
			const target = canvas(width, height);
			gpu = openPixelShader(target, grid);
			if (gpu) {
				output = target;
			}
		} catch (error) {
			if (backend === "gpu") {
				throw error;
			}
		}
		if (!gpu && backend === "gpu") {
			throw new Error("WebGL 2 is unavailable. Select Auto or CPU.");
		}
	}
	if (pixel && !gpu && !preview) {
		output = canvas(width, height);
	}
	function draw(frame, options) {
		const { shot, index, frames: count } = frameAt(movie, frame);
		paint(source, shot, index, count, fps, images, options);
		if (pixel) {
			const bytes = context.getImageData(0, 0, source.width, source.height);
			if (gpu) {
				if (gpu.gl.isContextLost()) {
					throw new Error("Graphics context lost. Retry on CPU.");
				}
				gpu.pass(bytes.data, true);
			} else {
				gradeCPU(bytes.data, new Uint32Array(bytes.data.buffer), source.width, source.height);
				context.putImageData(bytes, 0, 0);
				if (!preview) {
					const ctx = output.getContext("2d");
					ctx.imageSmoothingEnabled = false;
					ctx.drawImage(source, 0, 0, width, height);
				}
			}
		}
	}
	return {
		draw,
		canvas: output,
		frames,
		pixel,
		backend: gpu ? "WebGL 2" : pixel ? "CPU" : "Canvas 2D",
		close() {
			gpu?.gl.getExtension("WEBGL_lose_context")?.loseContext();
		},
	};
}
export async function exportMovie({ movie, images, backend, audio }, onProgress, signal) {
	const renderer = createRenderer(movie, images, backend);
	try {
		const { encodeFrames } = await import("./encode-mp4.mjs");
		const result = await encodeFrames(
			{
				...renderer,
				filmId: "studio",
				audio,
			},
			onProgress,
			signal,
		);
		return { ...result, backend: renderer.backend };
	} finally {
		renderer.close();
	}
}
