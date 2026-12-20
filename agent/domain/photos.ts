import type { Movie, Chunk } from "./composition.ts";
import settings from "../../sardine.config.json" with { type: "json" };
import { assetId, frameSegment, hash, visiblePhotoIds } from "./composition.ts";

import { validatePhoto } from "./photo-validation.ts";
export { validatePhoto, checkPhotoSize } from "./photo-validation.ts";

const { maxPhotos } = settings.studio;
export const maxPhotoInputs = 2 * maxPhotos; // A storyboard can compare two movies.
export const photoPath = (id: string) => "photos/" + assetId.parse(id);

type Album = Pick<Movie, "photoIds">;
export type PhotoRequest = {
	part?: { visual: Pick<Chunk["visual"], "photoIds"> };
	other?: Album;
} & ({ frame?: undefined; movie?: Album } | { frame: number; movie: Movie });
function requiredPhotos({ part, movie, other, frame }: PhotoRequest) {
	if (part) {
		return part.visual.photoIds ?? [];
	}
	if (frame === undefined) {
		return [...(movie?.photoIds ?? []), ...(other?.photoIds ?? [])];
	}
	if (!movie?.photoIds) {
		return [];
	}
	return visiblePhotoIds(movie, frameSegment(movie, frame).shot) ?? [];
}

export function photoInputs(input: PhotoRequest) {
	const ids = new Set(requiredPhotos(input).filter((id) => id !== null));
	if (ids.size > maxPhotoInputs) {
		throw new Error("Too many photos in one request");
	}
	return Array.from(ids, (id) => assetId.parse(id));
}

export async function savePhoto(
	store: { put: (path: string, data: Uint8Array<ArrayBuffer>) => Promise<void> },
	bytes: Uint8Array<ArrayBuffer>,
) {
	const mimeType = validatePhoto(bytes);
	const id = await hash(bytes);
	await store.put(photoPath(id), bytes);
	return { id, mimeType, bytes: bytes.byteLength };
}
