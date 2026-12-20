import { strings } from "./fields.ts";
import settings from "../../sardine.config.json" with { type: "json" };

export const { framesPerSecond: fps, audioSampleRate: sampleRate } = settings.media;
const { sectionSeconds, outputWidths, keyframeSeconds, previewWidth } = settings.portrait;

// Each illustration has four authored sections on the same design grid.
export const designWidth = 720;
export const designHeight = 1280;
export const authoredSectionSeconds = 3;
export const sectionCount = 4;
export const seconds = sectionCount * sectionSeconds;
export const frames = fps * seconds;
export const keyframeFrames = keyframeSeconds * fps;
export { sectionSeconds, keyframeSeconds };

function portraitSize(width: number) {
	const height = (width * designHeight) / designWidth;
	if (
		![width, height].every((value) => Number.isSafeInteger(value) && value > 0 && value % 2 === 0)
	) {
		throw new Error("Expected even portrait dimensions");
	}
	return { width, height };
}
export const resolutions = outputWidths.map(portraitSize);
export const [defaultResolution] = resolutions;
export const previewResolution = portraitSize(previewWidth);
if (
	!defaultResolution ||
	new Set(outputWidths).size !== outputWidths.length ||
	![fps, sampleRate, frames, keyframeFrames].every((n) => Number.isSafeInteger(n) && n > 0) ||
	!(sectionSeconds > 0)
) {
	throw new Error("Invalid portrait settings");
}

export function validateSceneIds(ids: unknown): ReadonlyArray<string> {
	if (!strings(ids) || !ids.length || new Set(ids).size !== ids.length) {
		throw new Error("Expected unique scene IDs");
	}
	for (const id of ids) {
		if (
			typeof id !== "string" ||
			!/^[a-z][a-z0-9-]*$/.test(id) ||
			["ready", "usage", "results"].includes(id)
		) {
			throw new Error("Invalid scene ID: " + id);
		}
	}
	return Object.freeze([...ids]);
}
export const sceneIds = validateSceneIds(settings.portrait.sceneIds);
export function isScenePath(path: string) {
	return sceneIds.some((id) => path === "/" + id);
}
