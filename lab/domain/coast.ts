import { elementAt } from "./sequence.ts";
import type { Pen } from "./surface.ts";
import type { StudioPage } from "./studio.ts";
import { rect, circle, path, seededRandom as random } from "./drawing.ts";

// Sky, horizon, water and headlands at successive times of day.
const skies = [
	["#303359", "#d76c65", "#ffae69", "#ffcb82", "#26828b", "#103955", "#9d5a5d", "#48425d"],
	["#16345a", "#498eac", "#ffb5a2", "#ffd1a6", "#359a9c", "#0b3950", "#757692", "#355875"],
	["#47284a", "#ca5263", "#ff8752", "#ffc473", "#ab5664", "#343054", "#904563", "#522b52"],
	["#101634", "#363974", "#9f699e", "#ec9693", "#565e98", "#111e40", "#4e437a", "#28294f"],
] as const;

function gradient(ctx: Pen, y: number, end: number, colors: Array<string>) {
	const fill = ctx.createLinearGradient(0, y, 0, end);
	colors.forEach((color: string, i: number) => fill.addColorStop(i / (colors.length - 1), color));
	return fill;
}
function lighthouse(ctx: Pen, x: number, y: number, s: number) {
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(s, s);
	const shadow = "#202039",
		wall = "#ffe3ad";
	path(
		ctx,
		[
			[-0.2, 0],
			[-0.12, -0.76],
			[0.12, -0.76],
			[0.2, 0],
		],
		wall,
	);
	path(
		ctx,
		[
			[-0.2, 0],
			[-0.12, -0.76],
			[0, -0.76],
			[-0.05, 0],
		],
		"#aa5a55",
	);
	for (const offset of [-0.25, -0.53]) {
		rect(ctx, 0.04, offset, 0.036, 0.08, shadow);
	}
	rect(ctx, -0.17, -0.8, 0.34, 0.06, shadow);
	rect(ctx, -0.12, -0.99, 0.24, 0.19, shadow);
	rect(ctx, -0.04, -0.96, 0.14, 0.13, "#fff8bc");
	path(
		ctx,
		[
			[-0.19, -0.98],
			[0, -1.13],
			[0.19, -0.98],
		],
		shadow,
	);
	rect(ctx, -0.012, -1.25, 0.024, 0.15, shadow);
	rect(ctx, -0.44, -0.2, 0.31, 0.23, wall);
	path(
		ctx,
		[
			[-0.51, -0.18],
			[-0.29, -0.36],
			[-0.07, -0.18],
		],
		shadow,
	);
	ctx.restore();
}
function pine(ctx: Pen, x: number, y: number, s: number, color: string) {
	for (let layer = 0; layer < 4; layer++) {
		const top = y - s * (1 - layer * 0.19),
			r = s * (0.085 + 0.035 * layer);
		path(
			ctx,
			[
				[x, top],
				[x - r, top + s * 0.41],
				[x + r, top + s * 0.41],
			],
			color,
		);
	}
}
function headland(
	ctx: Pen,
	w: number,
	h: number,
	depth: number,
	time: number,
	seed: number,
	color: string,
) {
	const front = depth === 2;
	const length = w * (elementAt([0.68, 0.54, 0.42], depth) + time * 0.036 * depth);
	const floor = h * (0.58 + depth * 0.045);
	const point = (i: number): [number, number] => {
		const u = i / 120;
		const relief =
			(1 - u) * (0.22 + 0.03 * Math.sin(u * 11 + seed) + 0.012 * Math.sin(u * 41 + seed));
		const height = front ? 0.16 * (1 - u) + 0.06 * Math.exp(-((u - 0.48) ** 2) / 0.024) : relief;
		return [u * length, floor - h * (height + 0.006 * random(i + seed))];
	};
	const points = Array.from({ length: 121 }, (_, i) => point(i));
	if (front) {
		lighthouse(ctx, length * 0.475, floor - 0.13 * h, Math.min(w, h) * 0.094);
	}
	path(ctx, [[0, floor], ...points], color);
	if (front) {
		for (let i = 0; i < 110; i++) {
			const [x, y] = elementAt(points, i);
			const size = (1 - i / 110) * h * (0.012 + random(i) * 0.047);
			if (i < 43 || i > 68) {
				pine(ctx, x, y + size * 0.16, size, color);
			}
			if (i % 4 === 0) {
				path(
					ctx,
					[
						[x, y],
						[x + w * 0.018, y + h * 0.041],
						[x - w * 0.005, y + h * 0.016],
					],
					"#ffd08520",
				);
			}
		}
	}
}
export function coast(ctx: Pen, page: StudioPage, t: number, w: number, h: number) {
	const index = page.order % skies.length;
	const [top, sky, glow, edge, water, deep, far, near] = elementAt(skies, index);
	const u = Math.min(w, h),
		horizon = h * 0.585;
	const drift = (t - 0.5) * page.motion,
		seed = index * 171;
	const sunX = w * (elementAt([0.675, 0.44, 0.55, 0.72], index) + drift * 0.025);
	const sunY = h * (elementAt([0.475, 0.439, 0.541, 0.393], index) + drift * 0.033);
	rect(ctx, 0, 0, w, horizon + 1, gradient(ctx, 0, horizon, [top, sky, glow, edge]));
	const radius = u * (index === 3 ? 0.052 : 0.09);
	const halo = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, u * 0.53);
	halo.addColorStop(0, "#ffdd8f98");
	halo.addColorStop(1, "#ff825400");
	rect(ctx, 0, 0, w, horizon, halo);
	if (index === 3) {
		for (let i = 0; i < 96; i++) {
			circle(
				ctx,
				w * random(i),
				horizon * random(i + 221),
				u * 0.0015 * random(i + 7),
				"#fffffbbf",
			);
		}
	}
	circle(ctx, sunX, sunY, radius, "#fff4bf");
	for (let i = 0; i < 24; i++) {
		const x = w * (random(i + seed) - 0.08 + drift * 0.04);
		const y = h * (0.32 + 0.25 * random(i + 201));
		const dx = u * (0.04 + random(i + 51) * 0.37);
		path(
			ctx,
			[
				[x, y],
				[x + dx * 0.5, y - u * 0.007],
				[x + dx, y],
				[x + dx * 0.17, y + u * 0.002],
			],
			"#ffe6b345",
		);
	}
	rect(ctx, 0, horizon, w, h - horizon, gradient(ctx, horizon, h, [edge, water, deep]));
	// Water ripples shorten near the horizon. Each glint follows the sun.
	for (let i = 0; i < 640; i++) {
		const v = random(i + 14);
		const y = horizon + (h - horizon) * v * v;
		const x = random(i + 44) * w + Math.sin(i + drift * 5) * u * 0.02;
		const distance = Math.abs(x - sunX) / u;
		const glint = distance < 0.018 + random(i + 60) * (0.07 + v * 0.11);
		const color = glint ? "#ffedb9ca" : i % 3 ? "#ffebc448" : "#142b522e";
		rect(
			ctx,
			x,
			y,
			u * (0.004 + random(i + 9) * 0.067) * (0.32 + v),
			u * (0.001 + 0.004 * v * v),
			color,
		);
	}
	for (let i = 0; i < 150; i++) {
		const v = random(i + 123);
		rect(
			ctx,
			sunX + (random(i * 36) - 0.55) * u * (0.11 + 0.14 * v) + u * 0.013 * Math.sin(i + drift * 9),
			horizon + h * v * v * 0.34,
			u * (0.005 + random(i + 3) * 0.06),
			u * 0.002,
			"#ffebb5ab",
		);
	}
	ctx.save();
	if (index === 1 || index === 2) {
		ctx.translate(w, 0);
		ctx.scale(-1, 1);
	}
	headland(ctx, w, h, 0, drift, seed, far);
	headland(ctx, w, h, 1, drift, seed + 20, near);
	headland(ctx, w, h, 2, drift, seed + 31, "#18213b");
	ctx.restore();
	const x = w * ((index % 2 ? 0.29 : 0.77) + drift * 0.07),
		y = h * (0.715 + 0.004 * Math.sin(10 * drift));
	const s = u * 0.086;
	path(
		ctx,
		[
			[x, y],
			[x, y - s],
			[x - s * 0.42, y],
		],
		"#fff2c7",
	);
	path(
		ctx,
		[
			[x + s * 0.04, y],
			[x + s * 0.04, y - s * 0.78],
			[x + s * 0.33, y],
		],
		"#ffbe8e",
	);
	path(
		ctx,
		[
			[x - s * 0.5, y + s * 0.04],
			[x + s * 0.43, y + s * 0.04],
			[x + s * 0.24, y + s * 0.18],
			[x - s * 0.38, y + s * 0.18],
		],
		"#172238",
	);
	for (let i = 0; i < 7; i++) {
		const x = w * (0.78 + random(i + 6) * 0.16 - drift * 0.19),
			y = h * (0.3 + random(i + 1) * 0.14);
		const span = u * (0.007 + random(i + 23) * 0.014),
			rise = span * (0.34 + 0.3 * Math.sin(drift * 12 + i));
		path(
			ctx,
			[
				[x - span, y - rise],
				[x - span * 0.4, y - rise * 0.8],
				[x, y],
				[x + span * 0.4, y - rise],
				[x + span, y - rise * 1.35],
			],
			"#25223d",
			u * 0.0028,
		);
	}
	// Dark foreground rocks move faster than the distant shoreline.
	for (const side of [0, 1]) {
		ctx.save();
		if (side) {
			ctx.translate(w, 0);
			ctx.scale(-1, 1);
		}
		const extent = w * (side ? 0.32 : 0.56) + drift * u * 0.14;
		const ridge = Array.from({ length: 66 }, (_, i): [number, number] => {
			const v = i / 65;
			return [
				v * extent,
				h *
					(1 -
						(1 - v) *
							((side ? 0.13 : 0.24) + 0.026 * Math.sin(i * 0.22) + random(i + side) * 0.04)),
			];
		});
		path(ctx, [[0, h], ...ridge], "#10192f");
		if (!side) {
			for (let i = 0; i < 28; i++) {
				const [x, y] = elementAt(ridge, i);
				pine(ctx, x, y + h * 0.035, (1 - i / 36) * u * (0.09 + 0.22 * random(i + 34)), "#10192f");
			}
		}
		ctx.restore();
	}
}
