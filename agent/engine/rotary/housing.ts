import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import { circle, rect, path, tau, seededRandom as noise } from "../../../lab/domain/drawing.ts";
import { wall, fraction } from "./geometry.ts";

export const ink = "#0B1125",
	gold = "#FFD567",
	cyan = "#62E6FF",
	white = "#FFFAE3";
export function metal(ctx: Pen, x: number, y: number, r: number, colors: Array<string>) {
	const grad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
	for (const [i, tone] of colors.entries()) {
		grad.addColorStop(i / (colors.length - 1), tone);
	}
	return grad;
}
export function ring(ctx: Pen, x: number, y: number, r: number, color: string, weight: number) {
	ctx.beginPath();
	ctx.arc(x, y, r, 0, tau);
	ctx.strokeStyle = color;
	ctx.lineWidth = weight;
	ctx.stroke();
}
const squash = (a: number) => Math.sign(a) * Math.abs(a) ** 0.72;
function oval(angle: number, k = 1): [number, number] {
	return [122 * k * squash(Math.cos(angle)), 151 * k * squash(Math.sin(angle))];
}
const shell = Array.from({ length: 161 }, (_, i) => oval((tau * i) / 160));
const lining = Array.from({ length: 193 }, (_, i) => wall((tau * i) / 192));

function bolt(ctx: Pen, x: number, y: number, i: number) {
	circle(ctx, x, y, 7.6, "#F7F1DC");
	circle(ctx, x, y - 1, 7.2, ink);
	const boltHead = Array.from({ length: 6 }, (_, j) => {
		const a = (tau * j) / 6 + i;
		return [x + 5.7 * Math.cos(a), y - 1 + 5.7 * Math.sin(a)];
	});
	path(ctx, boltHead, metal(ctx, x, y, 5, ["#FFFDEB", "#728399", "#374559"]));
	circle(ctx, x, y - 1, 2.7, "#232943");
}
function plug(ctx: Pen, x: number, y: number, tilt: number) {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(y * 0.003);
	const steel = metal(ctx, 30, 0, 9, ["#5B6588", "#F6FAFF", "#8493AA", "#464967"]);
	rect(ctx, 1, -9, 49, 18, ink, 2);
	rect(ctx, 2, -6.8, 46, 13.6, steel, 2);
	for (let i = 0; i < 5; i++) {
		path(
			ctx,
			[
				[7 + i * 4, -6],
				[5 + i * 4, 6],
			],
			"#363447",
			1.3,
		);
	}
	rect(ctx, 22, -11, 13, 22, ink, 2);
	rect(ctx, 23, -10, 11, 20, steel, 2);
	rect(ctx, 40, -5, 22, 10, "#F5F3DC", 3);
	for (let i = 0; i < 4; i++) {
		rect(ctx, 43 + 4 * i, -6, 2, 12, "#8C93B0");
	}
	rect(ctx, 60, -4, 8, 8, steel);
	path(
		ctx,
		[
			[68, 0],
			[80 + tilt * 7, 0],
			[94 + tilt * 7, y * 0.4],
			[145, y * 0.4],
		],
		ink,
		8,
	);
	path(
		ctx,
		[
			[68, -1],
			[80 + tilt * 7, -1],
			[94 + tilt * 7, y * 0.4],
			[145, y * 0.4],
		],
		"#8D6461",
		4,
	);
	ctx.restore();
}
function pipe(ctx: Pen, sign: number, t: number, active: boolean, load: number) {
	const intake = sign < 0;
	const points = [
		[-86, sign * 58],
		[-127, sign * 83],
		[-158, sign * 121],
		[-181, sign * 121],
	];
	for (const [width, col] of [
		[35, ink],
		[30, "#D8DDEE"],
		[26, "#596882"],
		[22, ink],
		[18, intake ? "#164364" : "#422D40"],
	] as const) {
		path(ctx, points, col, width);
	}
	for (let i = 0; i < 3; i++) {
		const p = fraction(i / 3 + t * (intake ? -1 : 1) * 0.84);
		const x = -100 - 55 * p,
			y = sign * (66 + 52 * p);
		const d = intake ? 1 : -1;
		path(
			ctx,
			[
				[x - 5 * d, y - 5 * d],
				[x + 5 * d, y - 5 * d],
				[x + 5 * d, y + 5 * d],
			],
			intake ? cyan : "#FF9954",
			2.5,
		);
	}
	if (!active) {
		return;
	}
	for (let j = 0; j < 20; j++) {
		const u = fraction(noise(j * 23 + 4) + t * (0.9 + noise(j + 18) * 0.5));
		const a = intake ? u : 1 - u;
		const x = -183 - a * 41,
			y = sign * (121 + Math.sin(j * 23 + t) * a * 18);
		ctx.save();
		ctx.globalAlpha = (1 - a) * 0.84;
		const size = 1 + 3 * noise(j + 256);
		rect(ctx, x, y, size, size, intake ? cyan : load > 0.55 ? gold : "#C0C9DE");
		ctx.restore();
	}
}

export function casing(ctx: Pen, tilt: number, pixel: boolean) {
	const depth = tilt * 84 + 5;
	ctx.save();
	for (let j = 1; j >= 0; j -= 0.04) {
		ctx.save();
		ctx.translate(j * depth, -j * depth * 0.17);
		const rib = Math.round(j * 25) % 5;
		path(
			ctx,
			shell,
			rib === 0
				? "#11182B"
				: rib === 1
					? "#A5A9B6"
					: metal(ctx, 0, 0, 112, ["#BDC4CF", "#656A86", "#444864", "#232940"]),
		);
		ctx.restore();
	}
	const front = pixel
		? ["#FFF4C7", "#FFE9B0", "#CCAB78", "#FFE1A8"]
		: ["#F8F9F4", "#C0D4DF", "#708CA8", "#D7E0E2"];
	path(ctx, shell, metal(ctx, 0, 0, 130, front));
	path(ctx, shell, ink, 2.4);
	path(
		ctx,
		shell.map(([x, y]) => [x * 0.98, y * 0.985]),
		"#FFFFFF8A",
		1.9,
	);
	for (let i = 0; i < 10; i++) {
		const channel = [];
		for (let j = 0; j < 18; j++) {
			channel.push(oval(((i + 0.14 + j * 0.042) * tau) / 10, 0.89));
		}
		path(ctx, channel, "#F8F2DF", 11);
		path(ctx, channel, "#363D57", 9);
		path(ctx, channel, "#141D36", 5);
		bolt(ctx, ...oval((tau * i) / 10, 0.907), i);
	}
	path(ctx, lining, ink);
	path(ctx, lining, "#151D30", 10);
	path(ctx, lining, "#FFBC6B", 5.5);
	path(ctx, lining, "#312335", 2.2);
	ctx.restore();
}
export function ports(ctx: Pen, tilt: number, time: number, load: number) {
	pipe(ctx, -1, time, true, load);
	pipe(ctx, 1, time, true, load);
	for (const y of [-14, 14]) {
		plug(ctx, 90, y, tilt);
	}
}
