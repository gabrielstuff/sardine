import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import {
	circle,
	clamp,
	ease,
	path,
	seededRandom as noise,
	tau,
} from "../../../lab/domain/drawing.ts";
import { band, oval, paint } from "./art.ts";

function corpuscle(ctx: Pen, x: number, y: number, r: number, angle: number) {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(angle);
	ctx.scale(r / 10, r / 10);
	oval(ctx, 0, 0, 10, 8, "#680D2D");
	oval(ctx, 0, -1, 9, 7, "#E9334D");
	oval(ctx, 0.5, -0.4, 5, 3.8, "#9D1939");
	oval(ctx, -2, -5, 4, 1.4, "#FFAF85", -0.16);
	ctx.restore();
}

function starCell(
	ctx: Pen,
	x: number,
	y: number,
	r: number,
	t: number,
	body: string,
	tips: number,
) {
	ctx.save();
	ctx.translate(x, y);
	ctx.beginPath();
	for (let i = 0; i < tips * 2; i++) {
		const a = (tau * i) / (tips * 2);
		const distance = r * (0.84 + 0.13 * Math.cos(t + 7 * a) + (i % 2 ? 0.28 : 0));
		ctx.lineTo(distance * Math.cos(a), distance * Math.sin(a) * 0.81);
	}
	ctx.closePath();
	ctx.fillStyle = body;
	ctx.fill();
	ctx.strokeStyle = "#913C3B";
	ctx.lineWidth = r * 0.09;
	ctx.stroke();
	oval(ctx, -r * 0.09, -r * 0.08, r * 0.69, r * 0.53, "#FFE992");
	ctx.restore();
}

export function cleaners(ctx: Pen, t: number, heal: number) {
	const moved = ease(heal * 1.52);
	let point;
	for (let i = 0; i < 6; i++) {
		const side = i % 2 ? 1 : -1;
		const travel = ease((heal - i * 0.063) * 1.5);
		const x = side * (73 + i * 19 - travel * (54 + i * 14)) + Math.cos(t * 2 + i) * 6;
		const y = 70 + i * 11 - 76 * travel + Math.sin(t * 3 + i) * 8;
		const r = (14 + noise(i) * 8) * (1 - ease((moved - 0.72) / 0.28) * 0.25);
		starCell(ctx, x, y, r, t * 4 + i, "#E98938", 13);
		oval(ctx, x, y, r * 0.54, r * 0.37, "#A94743", Math.sin(t * 3 + i) * 0.3);
		oval(ctx, x - 3, y - 2, r * 0.18, r * 0.11, "#EF8355");
		if (i === 0) {
			point = [x, y];
		}
	}
	return point;
}

export function resorbingCells(ctx: Pen, y: number, p: number, t: number) {
	const w = 52 * (1 - y / 425);
	for (let i = 0; i < 4; i++) {
		const side = i % 2 ? 1 : -1;
		const x = side * w * (i > 1 ? 1.09 : 0.48);
		const h = y + (i > 1 ? -17 : 7) + Math.sin(t * 5 + i) * 2;
		ctx.save();
		ctx.translate(x, h);
		ctx.rotate(i > 1 ? -side * 1.08 : side * -0.22);
		ctx.scale(0.77 + 0.24 * p, 0.88);
		paint(
			ctx,
			"M-23 -7 Q-13 -2 -5 -5 Q6 -2 22 -11 Q25 15 1 16 Q-21 17 -23 -7Z",
			"#FF9555",
			"#8D2E3A",
			2,
		);
		for (let k = 0; k < 4; k++) {
			const dx = k * 8 - 12;
			oval(ctx, dx, 5 + Math.sin(t * 4 + k) * 1.5, 2.8, 3.6, k % 2 ? "#99324A" : "#BB3C3B");
		}
		for (let k = 0; k < 12; k++) {
			const dx = k * 3 - 16;
			path(
				ctx,
				[
					[dx, -2],
					[dx, -6 - noise(k) * 4],
				],
				"#FFDA77",
				1.6,
			);
		}
		ctx.restore();
	}
	for (let i = 0; i < 28; i++) {
		const u = (noise(i * 3) + t * 0.91) % 1;
		const x = (noise(i * 8 + 91) - 0.5) * (w * 2 + 14);
		circle(ctx, x + Math.sin(7 * u + i) * 5, y + 9 + u * 30, (1 - u) * 2.8, "#FFFFA2");
	}
}

export function wound(ctx: Pen, progress: number, heal: number, t: number) {
	const marks: { platelets?: Array<number>; fibrin?: Array<number> } = {};
	const repaired = ease(heal);
	const filled = ease(progress / 0.35);
	const top = 44 - 76 * filled + 32 * repaired;
	ctx.save();
	ctx.globalAlpha = 1 - ease((heal - 0.22) / 0.48);
	const socket = paint(
		ctx,
		"M-60 -23 Q-39 -20 -27 -16 Q-7 -21 16 -15 L59 -24 C58 19 44 57 3 55 Q-50 52 -60 -23Z",
		"#451028",
		"#B4495A",
		3,
	);
	ctx.save();
	ctx.clip(socket);
	ctx.beginPath();
	ctx.moveTo(-57, top);
	ctx.quadraticCurveTo(0, top - 5, 57, top);
	ctx.quadraticCurveTo(55, 51, 0, 50);
	ctx.quadraticCurveTo(-55, 51, -57, top);
	ctx.fillStyle = band(ctx, -28, 76, "#AC1534", "#640D2B");
	ctx.fill();
	ctx.restore();
	for (let i = 0; i < 128; i++) {
		const seed = noise(i + 1);
		const age = clamp((progress - 0.21 * seed) / 0.19);
		if (!age) {
			continue;
		}
		const x = (noise(i + 70) - 0.5) * 103;
		const floor = 48 - x * x * 0.015;
		const y = floor - (floor - top) * noise(i + 90);
		const arc = 4 * age * (1 - age);
		const height = (5 + noise(i + 200) ** 3 * 64) * arc;
		corpuscle(
			ctx,
			x + Math.sin(t * 4 + i) * 1.4,
			y - height,
			age * (4.3 + 2 * noise(i + 30)),
			i + t * (0.21 + arc),
		);
	}
	const clump = ease((progress - 0.18) / 0.31);
	if (clump > 0) {
		for (let i = 0; i < 15; i++) {
			const x = (i % 2 ? 1 : -1) * (16 + noise(i + 74) * 23);
			const y = 2 + noise(i + 53) * 27;
			if (i === 14 && clump > 0.28 && heal < 0.4) {
				marks.platelets = [x, y];
			}
			starCell(ctx, x, y, clump * (5 + noise(i) * 6), i + 3 * t, "#E9A64E", 8);
		}
	}
	for (let i = 0; i < 51; i++) {
		const length = ease((progress - 0.52 - noise(i + 3) * 0.21) / 0.15);
		if (!length) {
			continue;
		}
		const x1 = (noise(i + 19) - 0.5) * 94,
			y1 = -14 + noise(i + 130) * 44;
		const x2 = (noise(i + 66) - 0.5) * 90,
			y2 = -8 + noise(i * 9) * 44;
		if (length === 1 && !marks.fibrin && heal < 0.4) {
			marks.fibrin = [(x1 + x2) / 2, (y1 + y2) / 2];
		}
		path(
			ctx,
			[
				[x1, y1],
				[x1 + length * (x2 - x1), y1 + length * (y2 - y1)],
			],
			i % 4 ? "#FFDB86CF" : "#FFFADE",
			i % 3 ? 0.9 : 1.55,
		);
	}
	ctx.restore();
	if (heal > 0 && heal < 1) {
		ctx.save();
		ctx.globalAlpha = 1 - ease((heal - 0.69) / 0.31);
		for (let row = 0; row < 5; row++) {
			const spread = ease(heal * 1.7 - row * 0.1);
			for (const side of [-1, 1]) {
				for (let i = 0; i < 3; i++) {
					const x = side * (53 - i * 21) + Math.sin(row * 3 + i) * 3;
					const r = 10 * ease((spread - i / 4) * 4);
					if (!r) {
						continue;
					}
					const y = 40 - row * 14 + Math.cos(i + row + side) * 2;
					oval(ctx, x, y, r * 1.4, r, ["#BA4D67", "#C16071", "#C6536F", "#E46B70", "#FF897D"][row]);
					oval(ctx, x, y, r * 0.5, r * 0.42, "#92304D");
				}
			}
		}
		ctx.restore();
	}
	return marks;
}
