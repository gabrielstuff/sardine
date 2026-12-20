import type { TitleCard } from "../lab/domain/contracts.ts";
import { InvalidMovie } from "./mp4.ts";
import { encodeText, assetId } from "./domain/asset-identity.ts";
import settings from "../sardine.config.json" with { type: "json" };
const { maxMovieSeconds, maxShots, maxTextLength, maxMotionFrames, palettes } = settings.landscape;
const paletteColors: Record<string, Array<string>> = palettes;
const [defaultPalette] = Object.keys(palettes);
const maxMovieFrames = maxMovieSeconds * settings.media.framesPerSecond;

type Fields = {
	shots?: unknown;
	audio?: unknown;
	asset?: unknown;
	frames?: unknown;
	title?: unknown;
	label?: unknown;
	palette?: unknown;
	motion?: unknown;
};
function record(value: unknown): value is Fields {
	return !!value && typeof value === "object" && !Array.isArray(value);
}
function rejectUnknownFields(value: Fields, allowed: Array<string>) {
	for (const key of Object.keys(value)) {
		if (!allowed.includes(key)) {
			throw new InvalidMovie("Unknown field: " + key);
		}
	}
}
function requireAssetId(value: unknown) {
	if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) {
		throw new InvalidMovie("Invalid asset ID");
	}
	return value;
}
function positiveInteger(value: unknown, max: number) {
	if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > max) {
		throw new InvalidMovie("Expected an integer between 1 and " + max);
	}
	return value;
}
function singleLine(value: unknown, max: number) {
	if (typeof value !== "string" || !value.trim() || value.length > max || /\p{C}/u.test(value)) {
		throw new InvalidMovie("Expected a single line of up to " + max + " characters");
	}
	return value;
}

function shot(value: unknown) {
	if (!record(value)) {
		throw new InvalidMovie("Expected a shot");
	}
	const frames = positiveInteger(value.frames, maxMovieFrames);
	if ("asset" in value) {
		rejectUnknownFields(value, ["frames", "asset"]);
		return { frames, asset: requireAssetId(value.asset) };
	}
	rejectUnknownFields(value, ["frames", "title", "label", "palette", "motion"]);
	const title = singleLine(value.title, maxTextLength);
	const label = value.label === undefined ? "SARDINE" : singleLine(value.label, maxTextLength);
	const palette = value.palette === undefined ? defaultPalette : value.palette;
	if (typeof palette !== "string" || !Object.hasOwn(palettes, palette)) {
		throw new InvalidMovie("Unknown palette");
	}
	const motion = positiveInteger(value.motion === undefined ? 1 : value.motion, maxMotionFrames);
	// Duration and position only affect the movie index. A card's pixels
	// depend on these values, the output format and the renderer revision.
	const colors = paletteColors[palette];
	if (colors.length !== 4) {
		throw new Error("A title card needs four colors.");
	}
	const card: TitleCard = {
		title,
		label,
		colors: [colors[0], colors[1], colors[2], colors[3]],
		motion,
	};
	return { frames, card: JSON.stringify(card) };
}

export async function plan(input: unknown) {
	if (
		!record(input) ||
		!Array.isArray(input.shots) ||
		!input.shots.length ||
		input.shots.length > maxShots
	) {
		throw new InvalidMovie("Use 1 to " + maxShots + " shots");
	}
	rejectUnknownFields(input, ["shots", "audio"]);
	const audio = input.audio === undefined ? undefined : requireAssetId(input.audio);
	const shots = input.shots.map(shot);
	const frames = shots.reduce((total, s) => total + s.frames, 0);
	if (frames > maxMovieFrames) {
		throw new InvalidMovie("Maximum duration is " + maxMovieSeconds + " seconds");
	}
	const unique = new Set(shots.map((s) => s.asset ?? s.card));
	const cards = new Map<string, Uint8Array<ArrayBuffer>>();
	const cardIds = new Map<string, string>();
	for (const recipe of unique) {
		if (recipe.startsWith("{")) {
			const bytes = encodeText(recipe);
			const id = await assetId("card", bytes);
			cards.set(id, bytes);
			cardIds.set(recipe, id);
		}
	}
	return {
		audio,
		frames,
		cards,
		shots: shots.map((s) => {
			const id = s.asset ?? cardIds.get(s.card);
			if (!id) {
				throw new Error("Missing card ID");
			}
			return { frames: s.frames, id };
		}),
	};
}
