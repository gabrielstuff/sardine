import { context2D } from "./domain/surface.ts";
import type { Pen, Surface } from "./domain/surface.ts";
import type { Film, Scene } from "./domain/scene.ts";
import {
	designWidth,
	designHeight,
	sceneIds,
	frames,
	fps,
	sectionSeconds,
	authoredSectionSeconds,
} from "./domain/render-settings.ts";
export { score } from "./domain/music.ts";
export { frames, fps, sampleRate, seconds } from "./domain/render-settings.ts";

function isScene(value: unknown): value is Scene {
	return (
		typeof value === "object" &&
		value !== null &&
		"episode" in value &&
		typeof value.episode === "string" &&
		!!value.episode &&
		"title" in value &&
		typeof value.title === "string" &&
		!!value.title &&
		"style" in value &&
		typeof value.style === "string" &&
		!!value.style &&
		(!("acceleratedCanvasMinWidth" in value) ||
			(typeof value.acceleratedCanvasMinWidth === "number" &&
				Number.isSafeInteger(value.acceleratedCanvasMinWidth) &&
				value.acceleratedCanvasMinWidth > 0)) &&
		"draw" in value &&
		typeof value.draw === "function" &&
		"music" in value &&
		typeof value.music === "function"
	);
}
// Browser and Node load only trusted modules in the configured catalog.
export const films = await Promise.all(
	sceneIds.map(async (id) => {
		const module: unknown = await import(`./scenes/${id}.ts`);
		if (
			!module ||
			typeof module !== "object" ||
			!("default" in module) ||
			!isScene(module.default)
		) {
			throw new Error("Invalid scene module: " + id);
		}
		return { ...module.default, id };
	}),
);

export function paint(canvas: Surface, film: Film, frameIndex: number) {
	return paintScene(context2D(canvas), canvas.width, canvas.height, film, frameIndex);
}
export function paintScene(
	context: Pen,
	width: number,
	height: number,
	film: Film,
	frameIndex: number,
) {
	if (!Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex >= frames) {
		throw new RangeError("Invalid frame");
	}

	context.save();
	try {
		context.scale(width / designWidth, height / designHeight);
		context.lineJoin = "round";
		context.lineCap = "round";
		const elapsed = frameIndex / fps;
		film.draw(
			context,
			elapsed * (authoredSectionSeconds / sectionSeconds),
			Math.floor(elapsed / sectionSeconds),
		);
	} finally {
		context.restore();
	}
}
