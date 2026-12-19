import {
	designWidth,
	designHeight,
	sceneIds,
	frames,
	fps,
	sectionSeconds,
	authoredSectionSeconds,
} from "./domain/render-settings.mjs";
export { score } from "./domain/music.mjs";
export { frames, fps, sampleRate, seconds } from "./domain/render-settings.mjs";

// Browser and Node load only trusted modules in the configured catalog.
export const films = await Promise.all(
	sceneIds.map(async (id) => {
		const { default: scene } = await import(`./scenes/${id}.mjs`);
		if (
			!scene.episode ||
			!scene.title ||
			!scene.style ||
			typeof scene.draw !== "function" ||
			typeof scene.music !== "function"
		) {
			throw new Error("Invalid scene module: " + id);
		}
		return { ...scene, id };
	}),
);

export function paint(canvas, film, frameIndex) {
	if (!Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex >= frames) {
		throw new RangeError("Invalid frame");
	}
	const context = canvas.getContext("2d");
	context.save();
	try {
		context.scale(canvas.width / designWidth, canvas.height / designHeight);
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
