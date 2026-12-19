import { loadImage } from "./canvas.mjs";
import { hash } from "../domain/composition.mjs";
import { checkPhotoSize, maxPhotoInputs, photoInputs, validatePhoto } from "../domain/photos.mjs";
import { librarySettings } from "../../lab/domain/library.mjs";

const maxHeaderBytes = 500_000;
const lengthBytes = Uint32Array.BYTES_PER_ELEMENT;
export const maxVisualBytes =
	maxHeaderBytes + 1 + maxPhotoInputs * (lengthBytes + librarySettings.maxPhotoBytes);

export async function loadPhotos(input, read) {
	const photos = new Map();
	for (const id of photoInputs(input)) {
		const bytes = await read(id);
		validatePhoto(bytes);
		if ((await hash(bytes)) !== id) {
			throw new Error("Photo content does not match its ID");
		}
		const image = await loadImage(bytes);
		checkPhotoSize(image.width, image.height);
		photos.set(id, image);
	}
	return photos;
}

// Each referenced ID has one big-endian byte count and image, in first-use order.
export async function readVisualRequest(bytes) {
	const newline = bytes.indexOf(10);
	if (newline < 1 || newline > maxHeaderBytes) {
		throw new Error("Missing or oversized visual header");
	}
	const input = JSON.parse(
		new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, newline)),
	);
	let offset = newline + 1;
	const photos = await loadPhotos(input, () => {
		if (offset + lengthBytes > bytes.length) {
			throw new Error("Missing photo length");
		}
		const size = bytes.readUInt32BE(offset);
		offset += lengthBytes;
		if (!size || size > librarySettings.maxPhotoBytes || offset + size > bytes.length) {
			throw new Error("Invalid photo length");
		}
		const data = bytes.subarray(offset, offset + size);
		offset += size;
		return data;
	});
	if (offset !== bytes.length) {
		throw new Error("Unexpected data after photos");
	}
	return { ...input, photos };
}
