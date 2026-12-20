import settings from "../../sardine.config.json" with { type: "json" };
import { assetId, frameSegment, hash, visiblePhotoIds } from "./composition.mjs";

import { validatePhoto } from "./photo-validation.mjs";
export { validatePhoto, checkPhotoSize } from "./photo-validation.mjs";

const { maxPhotos } = settings.studio;
export const maxPhotoInputs = 2 * maxPhotos; // A storyboard can compare two movies.
export const photoPath = (id) => "photos/" + assetId.parse(id);

function requiredPhotos({ part, movie, other, frame }) {
	if (part) {
		return part.visual.photoIds ?? [];
	}
	if (frame === undefined) {
		return [...(movie?.photoIds ?? []), ...(other?.photoIds ?? [])];
	}
	if (!movie.photoIds) {
		return [];
	}
	return visiblePhotoIds(movie, frameSegment(movie, frame).shot);
}

export function photoInputs(input) {
	const ids = new Set(requiredPhotos(input).filter((id) => id !== null));
	if (ids.size > maxPhotoInputs) {
		throw new Error("Too many photos in one request");
	}
	return Array.from(ids, (id) => assetId.parse(id));
}

export async function savePhoto(store, bytes) {
	const mimeType = validatePhoto(bytes);
	const id = await hash(bytes);
	await store.put(photoPath(id), bytes);
	return { id, mimeType, bytes: bytes.byteLength };
}
