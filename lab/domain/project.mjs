import { draftFilm, studio, validAspect } from "./studio.mjs";
import { parseEdit } from "./edit.mjs";

// Rebuild from validated settings. Never execute or fetch anything from a project.
export function readProject(value) {
	const { brief, seconds, aspect, look, uhd, sound, reference, photos, photoCount } = value ?? {};
	if (
		typeof brief !== "string" ||
		brief.length > studio.maxBriefLength ||
		!Number.isFinite(seconds) ||
		!validAspect(aspect) ||
		!studio.looks.includes(look) ||
		typeof uhd !== "boolean" ||
		typeof sound !== "boolean" ||
		!Array.isArray(photos) ||
		photos.length !== photoCount ||
		photos.some((name) => typeof name !== "string" || !name || name.length > 512)
	) {
		throw new Error("Choose a Sardine project JSON file with its original photo names.");
	}
	const project = {
		brief,
		seconds,
		aspect,
		look,
		uhd,
		sound,
		reference: reference === null ? null : parseEdit(reference),
		photos,
		photoCount,
	};
	if (project.reference && value.manualSettings !== undefined) {
		const { aspect: manualAspect, seconds: manualSeconds } = value.manualSettings ?? {};
		if (
			!validAspect(manualAspect) ||
			!Number.isFinite(manualSeconds) ||
			manualSeconds < 1 ||
			manualSeconds > studio.maxSeconds
		) {
			throw new Error("Check the saved aspect ratio and duration.");
		}
		project.manualSettings = { aspect: manualAspect, seconds: manualSeconds };
	}
	draftFilm(project);
	return project;
}

/** @template {{name:string}} T
 * @param {string[]} names
 * @param {T[]} selected
 * @returns {T[]}
 */
export function projectPhotos(names, selected) {
	const available = [...selected];
	return names.map((name) => {
		const index = available.findIndex((file) => file.name === name);
		if (index < 0) {
			throw new Error("Select the original photos together. Missing photo: " + name);
		}
		return available.splice(index, 1)[0];
	});
}
