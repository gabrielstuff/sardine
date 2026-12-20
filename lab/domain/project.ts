import { elementAt } from "./sequence.ts";
import type { Project } from "./contracts.ts";
import { fields, finite, strings } from "./fields.ts";
import { draftFilm, studio, validAspect } from "./studio.ts";
import { parseEdit } from "./edit.ts";

// Rebuild from validated settings. Never execute or fetch anything from a project.
export function readProject(input: unknown): Project {
	const value = fields(input);
	const { brief, seconds, aspect, look, uhd, sound, reference, photos, photoCount } = value;
	if (
		typeof brief !== "string" ||
		brief.length > studio.maxBriefLength ||
		!finite(seconds) ||
		!validAspect(aspect) ||
		typeof look !== "string" ||
		!studio.looks.includes(look) ||
		typeof uhd !== "boolean" ||
		typeof sound !== "boolean" ||
		!strings(photos) ||
		photos.length !== photoCount ||
		photos.some((name) => !name || name.length > 512)
	) {
		throw new Error("Choose a Sardine project JSON file with its original photo names.");
	}
	const project: Project = {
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
		const { aspect: manualAspect, seconds: manualSeconds } = fields(value.manualSettings);
		if (
			!validAspect(manualAspect) ||
			!finite(manualSeconds) ||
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

export function projectPhotos<T extends { name: string }>(
	names: Array<string>,
	selected: Array<T>,
): Array<T> {
	const available = [...selected];
	return names.map((name) => {
		const index = available.findIndex((file) => file.name === name);
		if (index < 0) {
			throw new Error("Select the original photos together. Missing photo: " + name);
		}
		return elementAt(available.splice(index, 1), 0);
	});
}
