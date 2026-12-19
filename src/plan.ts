import { InvalidMovie } from "./mp4.ts";
import { encode, identity } from "./renderer.ts";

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
function only(value: Fields, allowed: Array<string>) {
	for (const key of Object.keys(value)) {
		if (!allowed.includes(key)) {
			throw new InvalidMovie("Unknown field: " + key);
		}
	}
}
function name(value: unknown) {
	if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) {
		throw new InvalidMovie("Invalid asset ID");
	}
	return value;
}
function count(value: unknown, max: number) {
	if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > max) {
		throw new InvalidMovie("Expected an integer between 1 and " + max);
	}
	return value;
}
function line(value: unknown, max: number) {
	if (typeof value !== "string" || !value.trim() || value.length > max || /\p{C}/u.test(value)) {
		throw new InvalidMovie("Expected a single line of up to " + max + " characters");
	}
	return value;
}

function shot(value: unknown) {
	if (!record(value)) {
		throw new InvalidMovie("Expected a shot");
	}
	const frames = count(value.frames, 18_000);
	if ("asset" in value) {
		only(value, ["frames", "asset"]);
		return { frames, asset: name(value.asset) };
	}
	only(value, ["frames", "title", "label", "palette", "motion"]);
	const title = line(value.title, 48);
	const label = value.label === undefined ? "SARDINE" : line(value.label, 48);
	const palette = value.palette === undefined ? "abyss" : value.palette;
	if (palette !== "abyss" && palette !== "coral" && palette !== "paper") {
		throw new InvalidMovie("Unknown palette");
	}
	const motion = count(value.motion === undefined ? 1 : value.motion, 120);
	// Duration and position only affect the movie index. A card's pixels
	// depend exclusively on the fields below and the renderer revision.
	return { frames, card: JSON.stringify({ title, label, palette, motion }) };
}

export async function plan(input: unknown) {
	if (
		!record(input) ||
		!Array.isArray(input.shots) ||
		!input.shots.length ||
		input.shots.length > 256
	) {
		throw new InvalidMovie("Use 1 to 256 shots");
	}
	only(input, ["shots", "audio"]);
	const audio = input.audio === undefined ? undefined : name(input.audio);
	const shots = input.shots.map(shot);
	const frames = shots.reduce((total, s) => total + s.frames, 0);
	if (frames > 18_000) {
		throw new InvalidMovie("Maximum duration is 600 seconds");
	}
	const unique = new Set(shots.map((s) => s.asset ?? s.card));
	const cards = new Map<string, Uint8Array<ArrayBuffer>>();
	const names = new Map<string, string>();
	for (const recipe of unique) {
		if (recipe.startsWith("{")) {
			const bytes = encode(recipe);
			const id = await identity("card", bytes);
			cards.set(id, bytes);
			names.set(recipe, id);
		}
	}
	return {
		audio,
		frames,
		cards,
		shots: shots.map((s) => {
			const id = s.asset ?? names.get(s.card);
			if (!id) {
				throw new Error("Missing card ID");
			}
			return { frames: s.frames, id };
		}),
	};
}
