import { z } from "zod";
import { rotary, validateRotary } from "./rotary.ts";
import settings from "../../sardine.config.json" with { type: "json" };
import { sceneIds } from "../../lab/domain/render-settings.ts";
import { photoSlots } from "../../lab/domain/studio.ts";

import { hash } from "./hash.ts";
export { hash };

export const limits = settings.agent;
export const { audioSampleRate: sampleRate, framesPerSecond: defaultFps } = settings.media;
if (
	![
		limits.chunkSeconds,
		limits.localMaxParallel,
		limits.maxParallel,
		limits.maxChunks,
		limits.reviewSamples,
	].every((value) => Number.isSafeInteger(value) && value > 0)
) {
	throw new Error("Invalid scheduling or review settings");
}
export const assetId = z.string().regex(/^[0-9a-f]{64}$/);
export const photoIds = z.array(assetId).min(1).max(settings.studio.maxPhotos);
export const shotId = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const ratio = z.number().min(0).max(1);
const time = z.number().min(0).max(limits.maxSeconds);
const label = z
	.string()
	.trim()
	.min(1)
	.max(180)
	.regex(/^[^\p{C}]+$/u);
const heading = z.array(label.max(36)).min(1).max(3);
const endCard = z.strictObject({
	at: time,
	heading,
	detail: label.max(52),
	action: label.max(24),
});
const closing = endCard.extend({ footer: label.max(36).optional() }).optional();
const percent = z.number().int().min(0).max(100);
const tiers = z
	.strictObject({
		title: label.max(22),
		tag: label.max(24),
		heading: z.array(label.max(54)).min(1).max(2),
		question: heading.max(2),
		source: label.max(82),
		rows: z
			.array(z.strictObject({ heading: heading.max(2), detail: label.max(24).optional() }))
			.min(2)
			.max(4),
		roundStarts: z.array(time).min(1).max(4),
		entries: z
			.array(
				z.strictObject({
					label: label.max(22),
					tier: z.number().int().min(1).max(4),
					at: time,
					value: percent.optional(),
				}),
			)
			.min(2)
			.max(8),
		result: z.strictObject({ at: time, heading: label.max(32), unit: label.max(36) }),
		endCard: closing,
	})
	.describe(
		"9:16 tier list. Supply cards in deck order. Each round places two cards in order of their at times. Tier 1 is the top row. The last card wins.",
	);
const ranking = z
	.strictObject({
		layout: z.enum(["list", "podium"]),
		brand: label.max(20),
		heading: heading.max(2),
		context: label.max(42).optional(),
		source: label.max(68),
		entries: z
			.array(z.strictObject({ at: time, label: label.max(28) }))
			.min(3)
			.max(8),
		endCard: closing,
	})
	.describe(
		"9:16 countdown, lowest rank first and winner last. Reveal times in seconds, at least half a second apart.",
	);
const percentages = z
	.strictObject({
		layout: z.enum(["counter", "chart"]),
		brand: label.max(20),
		heading,
		context: label.max(42).optional(),
		metric: label.max(44),
		source: label.max(68),
		entries: z
			.array(
				z.strictObject({
					at: time,
					label: label.max(10),
					value: percent,
				}),
			)
			.min(2)
			.max(5),
		suffix: label.max(22).optional(),
		endCard: endCard.optional(),
	})
	.describe(
		"9:16 percentage comparison. Start at zero seconds. Allow at least one second per entry and end card.",
	);
const grid = percentages
	.omit({ suffix: true })
	.extend({
		layout: z.literal("grid"),
		question: z.strictObject({ label: label.max(22), detail: label.max(46) }).optional(),
		heading: heading.length(1),
		entries: z
			.array(
				z.strictObject({
					at: time,
					label: label.max(26),
					value: percent.min(1),
					detail: label.max(46).optional(),
				}),
			)
			.min(2)
			.max(6),
		endCard: endCard.extend({ heading: heading.length(1) }).optional(),
	})
	.describe(
		"Show shares of one total as 100 cells. Use two to six positive whole percentages adding to 100. A leading question shows the largest value before revealing labels with their values.",
	);
const guideEntry = z.strictObject({
	at: time,
	label: label.max(20),
	title: label.max(34),
	details: z.array(label.max(44)).min(1).max(2),
});
const guidePage = z.strictObject({
	series: label.max(38),
	folio: label.max(14),
	kicker: label.max(42),
	heading,
	marker: label.max(30).optional(),
	source: label.max(65).optional(),
	tip: label.max(46).optional(),
	captions: z
		.array(z.strictObject({ at: time, lines: heading.max(2), marker: label.max(30).optional() }))
		.max(8)
		.optional(),
});
const guide = z
	.discriminatedUnion("layout", [
		guidePage.extend({
			layout: z.literal("notes"),
			entries: z
				.array(guideEntry.extend({ label: label.max(3) }))
				.min(2)
				.max(3),
			stamp: label.max(15).optional(),
		}),
		guidePage.extend({
			layout: z.literal("columns"),
			entries: z
				.array(
					guideEntry.extend({
						title: label.max(17),
						details: z.array(label.max(23)).min(1).max(3),
					}),
				)
				.length(2),
		}),
		guidePage.extend({
			layout: z.literal("focus"),
			icon: z.enum(["clock", "book", "ruler", "compass", "case", "calendar"]),
		}),
	])
	.describe(
		"A portrait guide with timed notes, two columns or an animated illustration. Marker text must occur on a single line.",
	);

export type Shot = z.infer<typeof shotSchema>;
export type Layout<Key extends keyof Shot> = NonNullable<Shot[Key]>;
export type Recipe = z.infer<typeof recipeSchema>;
export type Movie = Recipe & Required<Pick<Recipe, "width" | "height" | "fps" | "music">>;
export type Visual = Omit<Shot, "id" | "note"> & { photoIds?: Array<string | null> };
export type Chunk = ReturnType<typeof segments>[number];
export type Plan = Awaited<ReturnType<typeof plan>>;
export type PlannedChunk = Plan["parts"][number];
export interface Issue {
	shot: string;
	code: string;
	message: string;
	fixed: boolean;
}

function checkMarker(lines: Array<string>, marker?: string) {
	if (marker && !lines.some((line) => line.includes(marker))) {
		throw new Error("Guide marker must occur on one line");
	}
}

function validateGuide(page: Layout<"guide">, duration: number) {
	checkMarker(page.heading, page.marker);
	for (const cue of page.captions ?? []) {
		checkMarker(cue.lines, cue.marker);
	}
	for (const items of ["entries" in page ? page.entries : [], page.captions ?? []]) {
		if (items.some((item, index) => (items[index + 1]?.at ?? duration) - item.at < 0.5 - 1e-9)) {
			throw new Error("Allow at least half a second per guide entry or caption");
		}
	}
}

const tooth = z
	.strictObject({
		style: z.enum(["pixel", "atlas"]),
		stage: z.enum([
			"intro",
			"extraction",
			"clot",
			"rewind",
			"resorption",
			"loose",
			"shedding",
			"healing",
			"eruption",
			"smile",
		]),
		cues: z
			.array(
				z.strictObject({
					at: time,
					tag: label.max(28).optional(),
					heading: heading.max(2),
					target: z
						.enum(["crown", "root", "successor", "platelets", "fibrin", "macrophage", "gum"])
						.optional(),
				}),
			)
			.max(8)
			.optional(),
	})
	.describe(
		"A 9:16 illustration of baby tooth loss. Each stage fills its shot. Optional French or English labels start at local times in seconds.",
	);
const dimension = z.number().int().min(180).max(3840).multipleOf(2);
const overlay = z
	.strictObject({
		type: z.enum(["text", "circle", "box"]),
		text: label.optional(),
		x: ratio,
		y: ratio,
		toX: ratio.optional(),
		toY: ratio.optional(),
		width: ratio.min(0.01),
		height: ratio.min(0.01),
		color: hex,
		start: time.optional(),
		end: time.optional(),
	})
	.describe(
		"Normalized center and size. Times in seconds within this shot. Optional eased motion to toX, toY.",
	);
const studioPage = z.strictObject({
	text: z
		.string()
		.max(120)
		.regex(/^[^\p{C}]*$/u),
	style: z.enum(settings.studio.looks.filter((name) => name !== "auto")),
	topic: z.enum(["city", "sea", "type", "mountain", "rotary"]),
	language: z.enum(["fr", "en"]),
	palette: z.tuple([hex, hex, hex]),
	order: z
		.number()
		.int()
		.min(0)
		.max(limits.maxShots - 1),
	count: z.number().int().min(1).max(limits.maxShots),
	startFrame: z
		.number()
		.int()
		.min(0)
		.max(limits.maxSeconds * 60),
	motion: ratio,
	cut: z.enum(["cut", "slide", "fade"]),
});
export const shotSchema = z.strictObject({
	id: shotId,
	seconds: time.positive(),
	scene: z
		.enum(sceneIds)
		.optional()
		.describe("Trusted catalog animation. Omit for a custom graphic."),
	title: label.optional(),
	body: label.optional(),
	label: label.optional(),
	caption: label.optional(),
	percentages: z.union([percentages, grid]).optional(),
	tiers: tiers.optional(),
	tooth: tooth.optional(),
	guide: guide.optional(),
	rotary: rotary.optional(),
	studio: studioPage.optional(),
	ranking: ranking.optional(),
	graphic: z.enum(["orbit", "bars", "wave", "none"]).optional(),
	values: z.array(z.number().positive().max(1e6)).min(1).max(12).optional(),
	background: hex.optional(),
	ink: hex.optional(),
	accent: hex.optional(),
	layers: z.array(overlay).max(24).optional(),
	transition: z.enum(["cut", "fade"]).optional(),
	note: z.number().int().min(28).max(84).optional(),
});
export const shotChanges = shotSchema.omit({ id: true }).partial();
export const recipeSchema = z.strictObject({
	title: label,
	width: dimension.optional(),
	height: dimension.optional(),
	fps: z.number().int().min(12).max(60).optional(),
	shots: z.array(shotSchema).min(1).max(limits.maxShots),
	photoIds: photoIds.optional().describe("Photo IDs in playback order for a Studio album."),
	music: ratio.optional().describe("Gain from 0 to 1. Zero mutes the score."),
	voice: assetId.optional().describe("ID of a previously imported mono WAV narration."),
});
function validateTiers(data: Layout<"tiers">, seconds: number) {
	const { entries, rows, roundStarts, result, endCard } = data;
	if (entries.length !== roundStarts.length * 2) {
		throw new Error("Provide two cards per round");
	}
	const counts = rows.map(() => 0);
	for (const entry of entries) {
		if (entry.tier > rows.length || ++counts[entry.tier - 1] > 4) {
			throw new Error("Use existing tiers with at most four cards each");
		}
	}
	const ordered = entries.toSorted((a, b) => a.at - b.at);
	const winner = ordered.at(-1);
	if (winner?.tier !== 1 || winner.value === undefined) {
		throw new Error("The last card needs a top tier and a percentage");
	}
	let next = 0;
	for (const [index, start] of roundStarts.entries()) {
		const first = ordered[2 * index].at;
		const second = ordered[2 * index + 1].at;
		if (start < next - 1e-9 || first - start < 1.5 - 1e-9 || second - first < 1.25 - 1e-9) {
			throw new Error("Allow 1.5 seconds for the first placement and 1.25 for the second");
		}
		next = second + 0.3;
	}
	if (
		result.at < next - 1e-9 ||
		(endCard?.at ?? seconds) - result.at < 1 ||
		(endCard && seconds - endCard.at < 1.5)
	) {
		throw new Error("Leave time for the tier result and end card");
	}
}
export function compose(input: unknown): Movie {
	const recipe = recipeSchema.parse(input);
	if (recipe.photoIds) {
		if (!recipe.shots.every((shot) => shot.studio)) {
			throw new Error("Use only Studio shots in a photo album");
		}
		if (recipe.shots.length < recipe.photoIds.length) {
			throw new Error("Provide at least one Studio shot per photo");
		}
	}
	const {
		width = limits.defaultWidth,
		height = limits.defaultHeight,
		fps = defaultFps,
		music = 0.36,
	} = recipe;
	if (width * height > limits.maxPixels || sampleRate % fps !== 0) {
		throw new Error(
			"Use at most " + limits.maxPixels + " pixels and an fps that divides " + sampleRate,
		);
	}
	const seen = new Set();
	let totalFrames = 0;
	const shots = recipe.shots.map((shot, order) => {
		if (seen.has(shot.id)) {
			throw new Error("Duplicate shot ID " + shot.id);
		}
		seen.add(shot.id);
		const frames = Math.round(shot.seconds * fps);
		if (frames < 1) {
			throw new Error("Shot shorter than one frame: " + shot.id);
		}
		const layouts = [
			shot.percentages,
			shot.ranking,
			shot.tiers,
			shot.tooth,
			shot.guide,
			shot.rotary,
		].filter(Boolean);
		const [portrait] = layouts;
		if (
			(shot.scene || portrait || shot.studio) &&
			[
				shot.title,
				shot.body,
				shot.label,
				shot.graphic,
				shot.values,
				shot.background,
				shot.ink,
				shot.accent,
			].some((v) => v !== undefined)
		) {
			throw new Error("Use layers over a catalog scene or a portrait layout.");
		}
		if (
			portrait &&
			(shot.scene || shot.caption || layouts.length > 1 || width * 16 !== height * 9)
		) {
			throw new Error("Use one portrait layout in its own 9:16 shot without a caption");
		}
		if (shot.studio && (portrait || shot.scene || shot.caption)) {
			throw new Error("Use one Studio layout in its own shot.");
		}
		if (shot.rotary) {
			validateRotary(shot.rotary, shot.seconds);
		} else if (shot.guide) {
			validateGuide(shot.guide, shot.seconds);
		} else if (shot.tooth) {
			const cues = shot.tooth.cues ?? [];
			if (cues.some((cue, index) => (cues[index + 1]?.at ?? shot.seconds) - cue.at < 0.5 - 1e-9)) {
				throw new Error("Allow at least half a second per tooth label");
			}
		} else if (shot.tiers) {
			validateTiers(shot.tiers, shot.seconds);
		} else if (shot.ranking || shot.percentages) {
			const portrait = shot.ranking ?? shot.percentages;
			if (!portrait) {
				throw new Error("Missing portrait settings.");
			}
			const { entries, endCard, layout, heading } = portrait;
			if (layout === "grid" && entries.reduce((total, row) => total + row.value, 0) !== 100) {
				throw new Error("Grid percentages must total 100");
			}
			if (layout === "podium" && ((endCard?.heading.length ?? 0) > 1 || endCard?.footer)) {
				throw new Error("Use one podium end heading and no footer");
			}
			if (layout === "chart" && (heading.length > 2 || (endCard?.heading.length ?? 0) > 2)) {
				throw new Error("Chart headings permit two lines");
			}
			const times = entries.map((entry) => entry.at);
			if (endCard) {
				times.push(endCard.at);
			}
			const minSeconds = shot.ranking ? 0.5 : 1;
			if (layout === "grid" && portrait.question) {
				if (times[0] < 1) {
					throw new Error("Allow at least one second for the grid question");
				}
			} else if (shot.percentages && times[0] !== 0) {
				throw new Error("Start comparisons at zero");
			}
			if (times.some((at, i) => (times[i + 1] ?? shot.seconds) - at < minSeconds - 1e-9)) {
				throw new Error("Allow at least " + minSeconds + " seconds per entry and end card");
			}
		}
		if (!shot.scene && !portrait && !shot.studio && !shot.title && !shot.layers?.length) {
			throw new Error("Custom shots require a title or layers");
		}
		if (shot.values && shot.graphic !== "bars") {
			throw new Error("Values require bars");
		}
		for (const layer of shot.layers ?? []) {
			const start = layer.start ?? 0,
				end = layer.end ?? shot.seconds;
			if (
				end > shot.seconds ||
				end <= start ||
				Math.ceil(start * fps) >= Math.min(frames, Math.ceil(end * fps))
			) {
				throw new Error("Empty or invalid layer time in " + shot.id);
			}
			if ((layer.type === "text") !== Boolean(layer.text)) {
				throw new Error("Only text layers require text");
			}
		}
		// Editing the length or order of a shot also changes later pages.
		if (shot.studio) {
			shot.studio.startFrame = totalFrames;
			shot.studio.order = order;
			shot.studio.count = recipe.shots.length;
		}
		totalFrames += frames;
		return shot;
	});
	if (totalFrames > limits.maxSeconds * fps) {
		throw new Error("Composition too long");
	}
	// Serialize omitted defaults in the same order as explicit ones.
	const movie = {
		...recipeSchema.parse({ ...recipe, shots, width, height, fps, music }),
		width,
		height,
		fps,
		music,
	};
	if (JSON.stringify(movie).length > 60_000) {
		throw new Error("Composition exceeds 60,000 characters");
	}
	if (segments(movie).length > limits.maxChunks) {
		throw new Error("Too many segments");
	}
	return movie;
}
export function timeline(movie: Movie) {
	let start = 0;
	return movie.shots.map((shot) => {
		const frames = Math.round(shot.seconds * movie.fps);
		const item = { shot, start, frames, end: start + frames };
		start += frames;
		return item;
	});
}
export function frameCount(movie: Movie) {
	return timeline(movie).at(-1)?.end ?? 0;
}
export function frameSegment(movie: Movie, index: number) {
	const item = timeline(movie).find(({ start, end }) => index >= start && index < end);
	if (!item) {
		throw new Error("Frame outside timeline");
	}
	return item;
}
export function visiblePhotoIds(movie: Movie, shot: Shot) {
	if (!movie.photoIds) {
		return undefined;
	}
	if (!shot.studio) {
		throw new Error("A photo album requires a Studio layout.");
	}
	const slots = photoSlots(shot.studio, movie.photoIds.length);
	// Preserve slot numbers for the painter without invalidating unrelated chunks.
	return movie.photoIds.map((id, index) => (slots.includes(index) ? id : null));
}
export function segments(movie: Movie) {
	const output = [];
	const step = limits.chunkSeconds * movie.fps;
	for (const { shot, frames } of timeline(movie)) {
		const photos = visiblePhotoIds(movie, shot);
		for (let from = 0; from < frames; from += step) {
			const count = Math.min(step, frames - from);
			// Only visible layers and photos contribute to the chunk cache key.
			const { id, note: _note, layers, ...source } = shot;
			const visual: Visual = source;
			if (photos) {
				visual.photoIds = photos;
			}
			const visible = layers?.filter(
				(layer) =>
					Math.ceil((layer.start ?? 0) * movie.fps) < from + count &&
					(layer.end ?? shot.seconds) * movie.fps > from,
			);
			output.push({
				shotId: id,
				from,
				count,
				frames,
				visual: { ...visual, layers: visible ?? [] },
			});
		}
	}
	return output;
}
export const movieId = (movie: Movie) => hash(JSON.stringify(movie));
export async function plan(movie: Movie, hasChunk: (key: string) => boolean | Promise<boolean>) {
	const { width, height, fps } = movie;
	const parts = await Promise.all(
		segments(movie).map(async (part) => {
			const { shotId, ...pixels } = part;
			const key = await hash(JSON.stringify([limits.revision, width, height, fps, pixels]));
			return { ...part, shotId, key };
		}),
	);
	const unique = [...new Map(parts.map((part) => [part.key, part])).values()];
	const missing = [];
	for (const part of unique) {
		if (!(await hasChunk(part.key))) {
			missing.push(part);
		}
	}
	missing.sort((left, right) => weight(right) - weight(left));
	return { parts, missing, frames: frameCount(movie), reused: parts.length - missing.length };
}
export function weight(part: Pick<Chunk, "count" | "visual">) {
	// Relative weights are scheduling hints from the 1080p cloud measurements.
	const weights: Record<string, number> = limits.sceneWeights;
	return part.count * (weights[part.visual.scene ?? ""] ?? 1);
}
export const theme = { background: "#091E2C", ink: "#FFF5DA", accent: "#71E7B8" };
function luminance(color: string) {
	const rgb = (color.slice(1).match(/../g) ?? [])
		.map((pair) => Number.parseInt(pair, 16) / 255)
		.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
	return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
export function contrast(a: string, b: string) {
	const x = luminance(a) + 0.05,
		y = luminance(b) + 0.05;
	return Math.max(x, y) / Math.min(x, y);
}
function readable(bg: string) {
	return contrast(bg, "#FFFFFF") > contrast(bg, "#000000") ? "#FFFFFF" : "#000000";
}
export function blocksRender(issue: Pick<Issue, "code">) {
	return ["contrast", "bounds"].includes(issue.code);
}
export function inspect(movie: Movie, repair = false) {
	const issues: Array<Issue> = [];
	const shots = movie.shots.map((original) => {
		const shot = structuredClone(original);
		const flag = (code: string, message: string, fixed = false) =>
			issues.push({ shot: shot.id, code, message, fixed });
		const palette = shot.studio?.palette;
		const background = palette?.[0] ?? shot.background ?? theme.background;
		// Photos replace the template background and use the album's fixed type colours.
		const usesPalette = !shot.scene && !movie.photoIds;
		if (usesPalette) {
			for (const [key, index, threshold] of [
				["ink", 1, 4.5],
				["accent", 2, 3],
			] as const) {
				if (shot.studio?.topic === "rotary" && (key === "accent" || !shot.studio.text)) {
					continue;
				}
				if (contrast(background, palette?.[index] ?? shot[key] ?? theme[key]) < threshold) {
					if (repair) {
						if (palette) {
							palette[index] = readable(background);
						} else {
							shot[key] = readable(background);
						}
					}
					flag("contrast", key + " contrast below " + threshold, repair);
				}
			}
		}
		const words = [shot.title, shot.body, shot.caption, shot.studio?.text]
			.filter(Boolean)
			.join(" ")
			.trim();
		if (words && words.split(/\s+/).length > shot.seconds * 4) {
			flag("pace", "Allow more reading time");
		}
		for (const [index, layer] of (shot.layers ?? []).entries()) {
			for (const [field, size] of [
				["x", "width"],
				["toX", "width"],
				["y", "height"],
				["toY", "height"],
			] as const) {
				const value = layer[field],
					edge = layer[size] / 2;
				if (value !== undefined && (value < edge || value > 1 - edge)) {
					if (repair) {
						layer[field] = Math.min(1 - edge, Math.max(value, edge));
					}
					flag("bounds", "Layer " + index + " crosses " + field, repair);
				}
			}
			if (usesPalette && layer.type === "text" && contrast(layer.color, background) < 4.5) {
				if (repair) {
					layer.color = readable(background);
				}
				flag("contrast", "Layer " + index + " text contrast", repair);
			}
		}
		return shot;
	});
	return { issues, movie: { ...movie, shots } };
}
