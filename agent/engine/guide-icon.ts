import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import { rect, circle, path, ease } from "../../lab/domain/drawing.ts";
import { sparkle } from "./portrait.ts";
import { Path2D } from "./canvas.ts";

const edge = "#211940",
	white = "#FFFAE9",
	gold = "#FFDC63",
	blue = "#9BCBFF",
	lilac = "#BFB2FF",
	coral = "#FF8966";
function shape(ctx: Pen, value: string, fill: string, weight = 7) {
	const p = new Path2D(value);
	ctx.fillStyle = fill;
	// oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- Canvas fill takes a Path2D.
	ctx.fill(p);
	ctx.lineWidth = weight;
	ctx.strokeStyle = edge;
	ctx.stroke(p);
}
function box(ctx: Pen, x: number, y: number, w: number, h: number, fill: string, r = 12) {
	rect(ctx, x - 4, y - 4, w + 8, h + 8, edge, r + 4);
	rect(ctx, x, y, w, h, fill, r);
}
function dot(ctx: Pen, x: number, y: number, r: number, fill: string) {
	circle(ctx, x, y, r + 6, edge);
	circle(ctx, x, y, r, fill);
}
function clock(ctx: Pen, t: number) {
	const ring = Math.sin(t * 35) * Math.exp(-((t % 0.99) * 3.3));
	for (const side of [-1, 1]) {
		path(
			ctx,
			[
				[63 * side, 100],
				[92 * side, 148],
			],
			edge,
			20,
		);
		ctx.save();
		ctx.scale(side, 1);
		ctx.translate(102, -109);
		ctx.rotate(0.73 + ring * 0.18);
		shape(ctx, "M-60 0 A60 45 0 0 1 60 0 Z", coral);
		ctx.restore();
	}
	dot(ctx, 0, 0, 136, gold);
	dot(ctx, 0, 0, 110, white);
	for (let i = 0; i < 12; i++) {
		ctx.rotate(Math.PI / 6);
		path(
			ctx,
			[
				[0, -95],
				[0, -85],
			],
			edge,
			6,
		);
	}
	path(
		ctx,
		[
			[-57, 33],
			[0, 0],
			[0, -78],
		],
		edge,
		13,
	);
	ctx.rotate(t * Math.PI * 0.65);
	path(
		ctx,
		[
			[0, 18],
			[0, -94],
		],
		coral,
		5,
	);
	dot(ctx, 0, 0, 7, coral);
}

function book(ctx: Pen, t: number) {
	shape(
		ctx,
		"M-189 -101 Q-90 -132 0 -81 Q74 -128 189 -101 V126 Q85 96 0 148 Q-88 96 -189 126Z",
		coral,
	);
	for (const sign of [-1, 1]) {
		ctx.save();
		ctx.scale(sign, 1);
		shape(ctx, "M0 -105 Q64 -151 171 -130 V97 Q78 72 0 118Z", white);
		for (let row = 0; row < 5; row++) {
			const y = -73 + row * 34;
			path(
				ctx,
				[
					[24, y],
					[67, y - 13],
					[row === 4 ? 89 : 141, y - 17],
				],
				row === 0 ? lilac : "#D0C6BD",
				10,
			);
		}
		ctx.restore();
	}
	shape(ctx, "M87 -134 L119 -135 V0 L104 -21 L87 1Z", gold, 5);
	const p = ease(((t % 2.1) - 0.1) / 1.72),
		c = Math.cos(Math.PI * p);
	const x = 163 * c,
		h = Math.sin(p * Math.PI) * 55;
	if (Math.abs(c) > 0.02) {
		shape(
			ctx,
			`M0 -105 Q${x * 0.6} ${-142 - h} ${x} ${-128 - h} V${97 - h} Q${x * 0.6} ${79 - h} 0 118Z`,
			c > 0 ? "#FFF0C3" : blue,
			5,
		);
	}
}

function ruler(ctx: Pen, t: number) {
	ctx.rotate(-0.29);
	box(ctx, -176, -27, 352, 110, gold, 12);
	for (let i = 0; i <= 18; i++) {
		const x = -154 + i * 17;
		path(
			ctx,
			[
				[x, -25],
				[x, i % 3 ? 0 : 20],
			],
			edge,
			4,
		);
	}
	dot(ctx, -140, 53, 8, lilac);
	ctx.translate(-60 + 52 * Math.sin(2 * t), -42);
	ctx.rotate(0.86);
	shape(ctx, "M-21 -168 H21 V-2 L0 46 L-21 -2Z", coral);
	box(ctx, -21, -190, 42, 38, white, 9);
	path(
		ctx,
		[
			[0, -140],
			[0, -7],
		],
		gold,
		9,
	);
	shape(ctx, "M-21 -3 L0 46 L21 -3Z", white, 5);
	path(
		ctx,
		[
			[0, 45],
			[0, 30],
		],
		edge,
		8,
	);
}

function compass(ctx: Pen, t: number) {
	dot(ctx, 0, -146, 29, gold);
	dot(ctx, 0, 0, 152, gold);
	dot(ctx, 0, 0, 127, white);
	for (let i = 0; i < 32; i++) {
		ctx.rotate(Math.PI / 16);
		path(
			ctx,
			[
				[0, -114],
				[0, i % 4 ? -108 : -96],
			],
			edge,
			i % 4 ? 3 : 6,
		);
	}
	ctx.rotate(0.55 + Math.sin(3 * t) * 0.46 + Math.sin(t * 5) * 0.12);
	shape(ctx, "M-28 0 L0 -115 L28 0Z", coral);
	shape(ctx, "M-28 0 L0 115 L28 0Z", blue);
	dot(ctx, 0, 0, 12, white);
}

function briefcase(ctx: Pen, t: number) {
	ctx.rotate(0.04 * Math.cos(t * 3));
	box(ctx, -59, -131, 118, 66, coral);
	box(ctx, -36, -110, 72, 49, lilac, 6);
	box(ctx, -170, -78, 340, 213, gold, 24);
	const open = Math.sin(t * 2.35) * 0.5 + 0.5;
	ctx.save();
	ctx.translate(48, -45 - open * 66);
	ctx.rotate(0.15);
	box(ctx, -83, -41, 153, 172, white);
	for (let i = 0; i < 3; i++) {
		path(
			ctx,
			[
				[-64, -14 + i * 18],
				[42, -14 + i * 18],
			],
			blue,
			7,
		);
	}
	ctx.restore();
	shape(
		ctx,
		"M-170 -61 Q-170 -78 -150 -78 H150 Q170 -78 170 -61 V-5 Q170 12 149 18 L0 52 L-149 18 Q-170 12 -170 -5Z",
		coral,
	);
	box(ctx, -26, 20, 52, 48, white, 8);
	circle(ctx, 0, 43, 7, edge);
}

function calendar(ctx: Pen, t: number) {
	box(ctx, -157, -127, 314, 270, white, 17);
	box(ctx, -157, -127, 314, 72, coral, 13);
	for (const x of [-92, -31, 31, 92]) {
		box(ctx, x - 7, -151, 14, 54, gold, 7);
	}
	for (let i = 0; i < 12; i++) {
		const x = (i % 4) * 68 - 102,
			y = Math.floor(i / 4) * 56 - 10;
		const active = i === 5;
		rect(ctx, x - 25, y - 18, 50, 37, active ? gold : i % 4 === 3 ? lilac : "#DEE8FF", 7);
		if (active) {
			const p = ease((t % 1.75) / 0.6);
			path(
				ctx,
				[
					[x - 14, y],
					[x - 3, y + 11],
					[x - 3 + p * 25, y + 11 - p * 32],
				],
				edge,
				7,
			);
		}
	}
}

const icons = { clock, book, ruler, compass, case: briefcase, calendar };
export function drawGuideIcon(ctx: Pen, icon: keyof typeof icons, t: number) {
	ctx.save();
	ctx.translate(348, 625 + 8 * Math.sin(t * 2.8));
	ctx.lineJoin = "round";
	ctx.lineCap = "round";
	const s = ease(t / 0.44);
	ctx.rotate(-0.11 + 0.045 * Math.cos(t * 2) + 0.18 * (1 - s));
	ctx.scale(0.86 + 0.14 * s, 0.86 + 0.14 * s);
	for (const [i, x, y] of [
		[1, -206, -115],
		[2, 208, 92],
		[3, -187, 143],
		[4, 179, -151],
	]) {
		sparkle(ctx, x, y, 18 + 6 * Math.sin(i + 3 * t), t * 0.4 + i, i % 2 ? white : gold);
	}
	ctx.save();
	ctx.shadowColor = "#1B123C50";
	ctx.shadowOffsetY = 12;
	circle(ctx, 0, 0, 193, "#9588F6");
	ctx.restore();
	circle(ctx, 0, 0, 181, lilac);
	icons[icon](ctx, t);
	ctx.restore();
}
