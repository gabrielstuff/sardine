import settings from "../../sardine.config.json" with { type: "json" };
import { assetId, frameSegment, hash, visiblePhotoIds } from "./composition.mjs";

const { maxPhotoEdge, maxPhotos } = settings.studio;
const { maxPhotoBytes } = settings.library;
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

export function checkPhotoSize(width, height) {
	if (!(width > 0 && height > 0 && width <= maxPhotoEdge && height <= maxPhotoEdge)) {
		throw new Error("Each photo edge must be between 1 and " + maxPhotoEdge + " pixels");
	}
}

function tag(view, offset) {
	return String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + offset, 4));
}

// Inspect the compressed headers in the Worker before storing or decoding pixels.
function png(view) {
	if (view.getUint32(4) !== 0x0d_0a_1a_0a || view.getUint32(8) !== 13 || tag(view, 12) !== "IHDR") {
		return false;
	}
	checkPhotoSize(view.getUint32(16), view.getUint32(20));
	let data = false;
	for (let offset = 33; offset + 12 <= view.byteLength;) {
		const size = view.getUint32(offset);
		const kind = tag(view, offset + 4);
		offset += size + 12;
		if (kind === "IHDR" || kind === "acTL") {
			return false;
		}
		if (kind === "IDAT" && size > 0) {
			data = true;
		}
		if (kind === "IEND") {
			return data && size === 0 && offset === view.byteLength;
		}
	}
	return false;
}

function jpeg(view) {
	if (view.getUint16(view.byteLength - 2) !== 0xff_d9) {
		return false;
	}
	let frame = false;
	for (let offset = 2; offset + 4 < view.byteLength;) {
		if (view.getUint8(offset++) !== 0xff) {
			return false;
		}
		while (offset < view.byteLength && view.getUint8(offset) === 0xff) {
			offset++;
		}
		if (offset + 3 >= view.byteLength) {
			return false;
		}
		const marker = view.getUint8(offset++);
		const size = view.getUint16(offset);
		if (size < 2 || offset + size >= view.byteLength - 2) {
			return false;
		}
		if (marker === 0xda) {
			return frame && size >= 8; // Start of scan.
		}
		if (marker >= 0xc0 && marker <= 0xc2) {
			if (frame || size < 11 || size !== 8 + 3 * view.getUint8(offset + 7)) {
				return false;
			}
			checkPhotoSize(view.getUint16(offset + 5), view.getUint16(offset + 3));
			frame = true;
		}
		offset += size;
	}
	return false;
}

function webp(view) {
	if (tag(view, 8) !== "WEBP" || view.getUint32(4, true) !== view.byteLength - 8) {
		return false;
	}
	for (let offset = 12; offset + 8 <= view.byteLength;) {
		const kind = tag(view, offset);
		const size = view.getUint32(offset + 4, true);
		const start = offset + 8;
		offset = start + size + (size % 2);
		if (offset > view.byteLength || kind === "ANIM" || kind === "ANMF") {
			return false;
		}
		if (kind === "VP8X") {
			if (size !== 10 || view.getUint8(start) & 2) {
				return false;
			}
			// Extended canvas dimensions are little-endian 24-bit values minus one.
			checkPhotoSize(
				1 + (view.getUint32(start + 4, true) & 0xff_ff_ff),
				1 + (view.getUint32(start + 6, true) >>> 8),
			);
		}
		if (kind === "VP8L" && size > 5 && view.getUint8(start) === 0x2f) {
			const bits = view.getUint32(start + 1, true);
			checkPhotoSize(1 + (bits & 0x3f_ff), 1 + ((bits >>> 14) & 0x3f_ff));
			return true;
		}
		if (kind === "VP8 " && size > 10 && (view.getUint32(start + 2) & 0xff_ff_ff) === 0x9d_01_2a) {
			checkPhotoSize(
				view.getUint16(start + 6, true) & 0x3f_ff,
				view.getUint16(start + 8, true) & 0x3f_ff,
			);
			return true;
		}
	}
	return false;
}

export function validatePhoto(bytes) {
	if (!ArrayBuffer.isView(bytes) || bytes.BYTES_PER_ELEMENT !== 1) {
		throw new Error("Provide photo bytes");
	}
	if (bytes.byteLength > maxPhotoBytes) {
		throw new Error("Photo exceeds " + maxPhotoBytes + " bytes");
	}
	if (bytes.byteLength >= 24) {
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
		if (view.getUint16(0) === 0xff_d8 && jpeg(view)) {
			return "image/jpeg";
		}
		if (view.getUint32(0) === 0x89_50_4e_47 && png(view)) {
			return "image/png";
		}
		if (tag(view, 0) === "RIFF" && webp(view)) {
			return "image/webp";
		}
	}
	throw new Error("Use a valid still JPEG, PNG or WebP photo");
}

export async function savePhoto(store, bytes) {
	const mimeType = validatePhoto(bytes);
	const id = await hash(bytes);
	await store.put(photoPath(id), bytes);
	return { id, mimeType, bytes: bytes.byteLength };
}
