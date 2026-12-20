import type { EditPlan } from "./contracts.ts";
import { fields, finite, strings, numbers } from "./fields.ts";
type Pixels = Uint8ClampedArray | Uint8Array;
interface Sample {
	at: number;
	data: Pixels;
	width?: number;
	pixel?: boolean;
}
import settings from "../../sardine.config.json" with { type: "json" };
import { studio, closestAspect, validAspect } from "./studio.ts";

// Older projects rounded detected cuts to five decimal places.
const minimumInterval = studio.minShotSeconds - 0.00001;

export function mediaURL(value: string) {
	let target;
	try {
		target = new URL(value);
	} catch {
		throw new Error("Paste a full video URL, including https://.");
	}
	if (
		(target.protocol !== "https:" &&
			!(
				target.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname)
			)) ||
		target.username ||
		target.password
	) {
		throw new Error("Choose an HTTPS video link without credentials.");
	}
	return target;
}
function color(c: Array<number>) {
	return (
		"#" +
		c
			.map((v) =>
				Math.max(0, Math.min(255, Math.round(v)))
					.toString(16)
					.padStart(2, "0"),
			)
			.join("")
	);
}
// Pixel art has strong edges at the same regular intervals on both axes.
// Use the original pixels here. Resampling would introduce a grid of its own.
export function hasPixelGrid({
	data,
	width,
	height,
}: {
	data: Pixels;
	width: number;
	height: number;
}) {
	if (data.length !== width * height * 4) {
		throw new Error("Expected RGBA pixels");
	}
	const horizontal = new Float64Array(width),
		vertical = new Float64Array(height);
	for (let y = 1; y < height; y++) {
		for (let x = 1; x < width; x++) {
			const i = 4 * (y * width + x);
			for (let c = i; c < i + 3; c++) {
				horizontal[x] = (horizontal[x] ?? 0) + Math.abs((data[c] ?? 0) - (data[c - 4] ?? 0));
				vertical[y] = (vertical[y] ?? 0) + Math.abs((data[c] ?? 0) - (data[c - 4 * width] ?? 0));
			}
		}
	}
	function periodic(edges: Float64Array, period: number) {
		const bins = new Float64Array(period);
		let total = 0;
		for (const [i, value] of edges.entries()) {
			bins[i % period] = (bins[i % period] ?? 0) + value;
			total += value;
		}
		const peak = Math.max(...bins);
		return total > width * height && peak * period > total * 2.35 && peak > total * 0.49;
	}
	for (let period = 3; period <= 12; period++) {
		if (periodic(horizontal, period) && periodic(vertical, period)) {
			return true;
		}
	}
	return false;
}
function spread({ data }: Sample) {
	let low = 255,
		high = 0;
	for (let i = 0; i < data.length; i += 4) {
		const l = ((data[i] ?? 0) + (data[i + 1] ?? 0) * 2 + (data[i + 2] ?? 0)) / 4;
		low = Math.min(low, l);
		high = Math.max(high, l);
	}
	return high - low;
}
function transitionAt(samples: Array<Sample>, index: number) {
	const current = samples[index],
		next = samples[index + 1],
		previous = samples[index - 1];
	if (!next || !previous || !current?.width) {
		return "cut";
	}
	if (spread(current) < Math.min(spread(previous), spread(next)) * 0.45) {
		return "fade";
	}
	// A wipe continues across one side of the image after the cut.
	const sides: [number, number] = [0, 0];
	for (let i = 0; i < current.data.length; i += 4) {
		const side = (i / 4) % current.width >= current.width / 2 ? 1 : 0;
		for (let j = i; j < i + 3; j++) {
			sides[side] += Math.abs((current.data[j] ?? 0) - (next.data[j] ?? 0));
		}
	}
	const scale = current.data.length * 0.375;
	const a = sides[0] / scale,
		b = sides[1] / scale;
	return Math.max(a, b) > Math.max(14, Math.min(a, b) * 2) ? "slide" : "cut";
}
export function readEdit(
	samples: Array<Sample>,
	duration: number,
	width: number,
	height: number,
): EditPlan {
	if (
		!samples[0]?.data.length ||
		samples.some(({ data }) => data.length % 4 !== 0 || data.length !== samples[0]?.data.length) ||
		!finite(duration) ||
		duration < 1 ||
		duration > studio.maxSeconds ||
		!width ||
		!height
	) {
		throw new Error("Use at least one second of readable video.");
	}
	const cuts: Array<number> = [],
		rgb = [0, 0, 0],
		swatches = new Map<number, { rgb: Array<number>; weight: number }>(),
		deltas: Array<number> = [];
	const transitions = { cut: 0, fade: 0, slide: 0 };
	let previous: Pixels | undefined;
	for (const [index, { at, data }] of samples.entries()) {
		let delta = 0;
		for (let i = 0; i < data.length; i += 4) {
			const r = data[i] ?? 0,
				g = data[i + 1] ?? 0,
				b = data[i + 2] ?? 0;
			const l = (r * 3 + g * 6 + b) / 10;
			for (let j = 0; j < 3; j++) {
				rgb[j] = (rgb[j] ?? 0) + (data[i + j] ?? 0);
				if (previous) {
					delta += Math.abs((previous[i + j] ?? 0) - (data[i + j] ?? 0));
				}
			}
			if (l > 40 && l < 231) {
				const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
				const swatch = swatches.get(key) ?? { rgb: [r, g, b], weight: 0 };
				swatch.weight += 0.05 + ((Math.max(r, g, b) - Math.min(r, g, b)) / 128) ** 2;
				swatches.set(key, swatch);
			}
		}
		if (previous) {
			delta /= data.length * 0.75;
			deltas.push(delta);
			const recent = deltas.slice(-7, -1).sort((a, b) => a - b);
			const baseline = recent[Math.floor(recent.length / 2)] ?? 0;
			if (
				delta > Math.max(14, baseline * 2.7) &&
				at - (cuts.at(-1) ?? 0) >= minimumInterval &&
				duration - at >= minimumInterval &&
				cuts.length < settings.agent.maxShots - 1
			) {
				cuts.push(at);
				transitions[transitionAt(samples, index)]++;
			}
		}
		previous = data;
	}
	const bytesPerSample = samples[0].data.length;
	const mean = rgb.map((v) => (v * 4) / samples.length / bytesPerSample);
	const accent = [...swatches.values()].sort((a, b) => b.weight - a.weight)[0]?.rgb ?? mean;
	const palette = [
		color(mean.map((v) => 10 + v * 0.225)),
		color(mean.map((v) => 224 + v * 0.12)),
		color(accent.map((v) => 58 + v * 0.76)),
	];
	const median = deltas.sort((a, b) => a - b)[Math.floor(deltas.length / 2)] ?? 0;
	return {
		duration,
		cuts,
		palette,
		aspect: closestAspect(width, height),
		motion: Math.min(1, 0.15 + median / 24),
		transition:
			Object.keys(transitions)
				.filter((type): type is keyof typeof transitions => Object.hasOwn(transitions, type))
				.sort((a, b) => transitions[b] - transitions[a])[0] ?? "cut",
		...(samples.filter((s) => s.pixel).length >= 2 ? { look: "pixel" } : null),
	};
}

export function parseEdit(input: unknown): EditPlan {
	const { duration, cuts, palette, transition, motion, aspect, look } = fields(input);
	if (
		!finite(duration) ||
		duration < 1 ||
		duration > studio.maxSeconds ||
		!numbers(cuts) ||
		cuts.length >= settings.agent.maxShots ||
		[...cuts, duration].some(
			(at, i) => !Number.isFinite(at) || at - (cuts[i - 1] ?? 0) < minimumInterval,
		) ||
		!validAspect(aspect) ||
		(look !== undefined && (typeof look !== "string" || !studio.looks.includes(look))) ||
		typeof transition !== "string" ||
		!["cut", "slide", "fade"].includes(transition) ||
		!finite(motion) ||
		motion < 0 ||
		motion > 1 ||
		!strings(palette) ||
		palette.length !== 3 ||
		!palette.every((v) => /^#[a-f0-9]{6}$/iu.test(v))
	) {
		throw new Error("Invalid edit plan. Check the duration, cuts, colours, shape and motion.");
	}
	return { duration, cuts, palette, transition, motion, aspect, look };
}
