import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import { createCanvas } from "../canvas.ts";
import { rect, seededRandom as noise, tau, path, ease } from "../../../lab/domain/drawing.ts";
import { oval, band, paint } from "./art.ts";

function cell(ctx: Pen, x: number, y: number, r: number, n: number, hue: string) {
	const theta = (noise(n + 16) - 0.5) * 2;
	oval(ctx, x, y, r, r * 0.75, hue, theta);
	oval(ctx, x - r * 0.12, y - r * 0.1, r * 0.42, r * 0.31, "#641D40A3", theta);
	oval(ctx, x - r * 0.31, y - r * 0.36, r * 0.2, r * 0.07, "#FFE6BA6C", theta);
}
function marrow(ctx: Pen) {
	rect(ctx, -500, 118, 1000, 1130, band(ctx, 115, 725, "#FFEDBA", "#D49370", "#693746"));
	for (let row = 0; row < 21; row++) {
		for (let col = -8; col <= 8; col++) {
			const n = row * 49 + col;
			const x = col * 64 + (row % 2) * 32 + 5 * Math.sin(col + row * 2);
			const y = 147 + row * 50 + 6 * Math.cos(col * 0.9 + row);
			const points = Array.from({ length: 6 }, (_, i): [number, number] => {
				const a = (tau * i) / 6 + 1.57 + noise(n) * 0.42;
				const r = 0.8 + noise(n * 21 + i) * 0.37;
				return [
					x + 30 * r * Math.cos(a) + (noise(n * 21 + 80) - 0.5) * 11,
					y + 25 * r * Math.sin(a) + (noise(n * 21 + 71) - 0.5) * 9,
				];
			});
			ctx.beginPath();
			ctx.moveTo((points[0][0] + points[5][0]) / 2, (points[0][1] + points[5][1]) / 2);
			for (const [i, p] of points.entries()) {
				const next = points[(i + 1) % 6];
				ctx.quadraticCurveTo(...p, (p[0] + next[0]) / 2, (p[1] + next[1]) / 2);
			}
			ctx.closePath();
			ctx.fillStyle = ["#A74554", "#802743", "#993B4D", "#AA5354"][Math.floor(noise(n) * 4)];
			ctx.fill();
			ctx.strokeStyle = "#B76B56";
			ctx.lineWidth = 3;
			ctx.stroke();
			ctx.save();
			ctx.clip();
			for (let j = 0; j < 13; j++) {
				const seed = n * 79 + j;
				oval(
					ctx,
					x + noise(seed) * 46 - 23,
					y + noise(seed + 67) * 36 - 18,
					1 + noise(seed + 88) * 4,
					2 + noise(seed + 42) * 4,
					j % 3 ? "#52152F55" : "#F9B2736F",
				);
			}
			ctx.restore();
		}
	}
}
function bed(regrown = false) {
	const canvas = createCanvas(1600, 2064),
		ctx = canvas.getContext("2d");
	ctx.scale(1.6, 1.6);
	ctx.translate(500, 64);
	rect(ctx, -500, -28, 1000, 1260, "#95314B");
	marrow(ctx);
	if (regrown) {
		paint(
			ctx,
			"M-69 114 Q-61 268 -38 376 C-23 427 22 427 39 362 Q69 235 74 118Z",
			"#7E2641",
			"#FFDBA9",
			14,
		);
	} else {
		paint(
			ctx,
			"M-66 16 Q-53 96 -83 210 Q-104 319 -151 357 L-154 718 Q-155 808 -76 827 Q9 849 92 824 Q146 802 146 750 L151 371 Q94 293 79 208 Q63 116 62 25Z",
			"#7E2641",
			"#FFDBA9",
			14,
		);
		for (let j = 0; j < 200; j++) {
			const y = 80 + noise(j + 172) * 732;
			const w = Math.min(127, 41 + 0.16 * y);
			cell(
				ctx,
				(noise(j) - 0.5) * w * 2,
				y,
				9 + noise(j + 88) * 15,
				j,
				j % 2 ? "#B74E59" : "#9A384C",
			);
		}
	}
	for (const side of [-1, 1]) {
		ctx.save();
		ctx.scale(side, 1);
		paint(
			ctx,
			"M145 104 C165 168 166 293 197 329 Q239 373 266 285 L301 100Z",
			"#7D2D40",
			"#FFE1AD",
			13,
		);
		ctx.restore();
	}
	rect(ctx, -500, 0, 1000, 119, band(ctx, 0, 119, "#9C3654", "#C75968", "#8D304C"));
	for (let j = 0; j < 156; j++) {
		const n = j + 90;
		oval(
			ctx,
			noise(n) * 1000 - 500,
			39 + noise(n + 100) * 75,
			4 + noise(n + 35) * 29,
			noise(n + 13) * 3 + 1,
			"#FFBE9166",
			(noise(n + 61) - 0.5) * 0.81,
		);
	}
	for (let row = 0; row < 4; row++) {
		for (let i = -21; i <= 21; i++) {
			const n = 85 * row + i;
			const x = i * 26 + 12 * (row % 2);
			const y = -18 + 15 * row + Math.sin(x * 0.043) * 3 + noise(n) * 4;
			cell(ctx, x, y, 12 + noise(n + 55) * 5, n, ["#F78077", "#E66A76", "#CD5D75", "#B94B6D"][row]);
		}
	}
	for (const side of [-1, 1]) {
		ctx.save();
		ctx.scale(side, 1);
		const capillary = "M28 37 C95 27 136 101 202 86 Q306 47 457 82";
		for (const [width, color] of [
			[27, "#642038"],
			[20, "#B13049"],
			[13, "#630F2A"],
		] as const) {
			paint(ctx, capillary, null, color, width);
		}
		ctx.restore();
	}
	return canvas;
}

let tissue: ReturnType<typeof bed> | undefined, healed: ReturnType<typeof bed> | undefined;
export function section(ctx: Pen, t: number, eruption: number) {
	tissue ??= bed();
	ctx.drawImage(tissue, -500, -64, 1000, 1290);
	if (eruption > 0.63) {
		healed ??= bed(true);
		ctx.save();
		ctx.globalAlpha = ease((eruption - 0.63) / 0.37);
		ctx.drawImage(healed, -500, -64, 1000, 1290);
		ctx.restore();
	}
	for (const [width, color] of [
		[26, "#642038"],
		[18, "#B13049"],
		[12, "#630F2A"],
	] as const) {
		paint(ctx, "M-30 37 Q0 32 30 37", null, color, width);
	}
	for (const side of [-1, 1]) {
		for (let i = 0; i < 11; i++) {
			const v = (i / 11 + t * 0.33) % 1,
				u = 1 - v;
			const x = u ** 3 * 28 + 3 * u * u * v * 95 + 3 * u * v * v * 136 + v ** 3 * 202;
			const y = u ** 3 * 37 + 3 * u * u * v * 27 + 3 * u * v * v * 101 + v ** 3 * 86;
			oval(ctx, x * side, y, 4.2, 2.4, "#FF8170", side * Math.sin(v * 4));
		}
	}
}

export function ligament(ctx: Pen, x: number, length: number, width: number) {
	for (const side of [-1, 1]) {
		for (let y = 8; y < length - 9; y += 11) {
			const start = x + side * width * (1 - y / 425);
			path(
				ctx,
				[
					[start, y],
					[start + side * 16, y - 10],
				],
				"#EDA682",
				3,
			);
		}
	}
}

export function follicle(ctx: Pen, top: number, bottom: number) {
	ctx.beginPath();
	ctx.moveTo(-137, top + 88);
	ctx.bezierCurveTo(-131, top - 59, 136, top - 49, 135, top + 83);
	ctx.quadraticCurveTo(132, bottom + 1, 60, bottom + 9);
	ctx.quadraticCurveTo(-141, bottom + 62, -137, top + 88);
	ctx.closePath();
	ctx.fillStyle = "#712640";
	ctx.fill();
	ctx.lineWidth = 11;
	ctx.strokeStyle = "#D86C77";
	ctx.stroke();
	ctx.lineWidth = 3;
	ctx.strokeStyle = "#FFE3C0";
	ctx.stroke();
}
