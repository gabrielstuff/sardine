import { InvalidMedia } from "./invalid-media.ts";
import { limits, sampleRate } from "./composition.ts";

// Accept only PCM. Reject compressed data, URLs and arbitrary file paths.
export function readVoice(wav: Uint8Array<ArrayBuffer>) {
	const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
	const tag = (offset: number) => String.fromCharCode(...wav.subarray(offset, offset + 4));
	if (tag(0) !== "RIFF" || tag(8) !== "WAVE") {
		throw new InvalidMedia("Expected a WAV file");
	}
	let format = false;
	for (let offset = 12; offset + 8 <= wav.length;) {
		const length = view.getUint32(offset + 4, true),
			start = offset + 8;
		if (start + length > wav.length) {
			break;
		}
		if (tag(offset) === "fmt " && length >= 16) {
			format =
				view.getUint16(start, true) === 1 &&
				view.getUint16(start + 2, true) === 1 &&
				view.getUint32(start + 4, true) === sampleRate &&
				view.getUint16(start + 14, true) === 16;
		}
		if (
			tag(offset) === "data" &&
			format &&
			length > 0 &&
			length % 2 === 0 &&
			length <= limits.maxSeconds * sampleRate * 2
		) {
			return wav.slice(start, start + length);
		}
		offset = start + length + (length % 2);
	}
	throw new InvalidMedia("Use mono signed 16-bit PCM WAV at " + sampleRate + " Hz");
}
