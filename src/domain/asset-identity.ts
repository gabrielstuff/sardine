import settings from "../../sardine.config.json" with { type: "json" };
import type { MediaKind } from "../../lab/domain/contracts.ts";
export type AssetInput = "card" | MediaKind;
export const encodeText = (value: string) => new TextEncoder().encode(value);

export async function digest(bytes: Uint8Array<ArrayBuffer>) {
	return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).toHex();
}

// Use only the encoder inputs that can affect this asset. Cards already carry
// their resolved colors. A new palette or a change to pricing leaves them reusable.
export async function assetId(kind: AssetInput, bytes: Uint8Array<ArrayBuffer>, config = settings) {
	const { framesPerSecond, audioSampleRate } = config.media;
	const { cacheRevision, width, height, maxMovieSeconds, maxImportSeconds } = config.landscape;
	const format =
		kind === "audio"
			? [audioSampleRate, maxMovieSeconds]
			: [width, height, framesPerSecond, maxImportSeconds];
	return digest(encodeText(JSON.stringify([cacheRevision, kind, format, await digest(bytes)])));
}
