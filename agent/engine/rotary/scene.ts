import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import type { Rotary, EngineState } from "../../domain/rotary.ts";
import { circle, rect, path, ease, clamp } from "../../../lab/domain/drawing.ts";
import { engineState } from "../../domain/rotary.ts";
import { ink, gold, cyan, white, casing, ports } from "./housing.ts";
import { fraction } from "./geometry.ts";
import { rotaryMotion, stages } from "./rotor.ts";

const strings = {
	fr: {
		phases: ["ADMISSION", "COMPRESSION", "DÉTENTE", "ÉCHAPPEMENT"],
		speed: "TR/MIN",
		real: "TEMPS RÉEL",
		slow: "RALENTI",
		count: "COMBUSTIONS / S",
		single: "1 ROTOR",
		pair: "2 ROTORS",
		motor: "MOTEUR ROTATIF",
	},
	en: {
		phases: ["INTAKE", "COMPRESSION", "POWER", "EXHAUST"],
		speed: "RPM",
		real: "REAL TIME",
		slow: "SLOW MOTION",
		count: "FIRINGS / S",
		single: "1 ROTOR",
		pair: "2 ROTORS",
		motor: "ROTARY ENGINE",
	},
};

function type(
	ctx: Pen,
	pixel: boolean,
	line: string,
	x: number,
	y: number,
	size: number,
	color: string,
	limit: number,
) {
	ctx.font = pixel ? size + "px Pixel" : size + "px Jakarta800";
	ctx.fillStyle = color;
	ctx.textBaseline = "alphabetic";
	ctx.textAlign = "center";
	ctx.fillText(line, x, y + size * (pixel ? 0.44 : 0.36), limit);
}
function dial(ctx: Pen, pixel: boolean, rpm: number, unit: string, time: number) {
	ctx.save();
	ctx.translate(558, 1037);
	const max = Math.max(10_000, Math.ceil(rpm / 2000) * 2000);
	circle(ctx, 0, 0, 87, "#465670");
	circle(ctx, 0, 0, 84, ink);
	const start = Math.PI * 0.78,
		sweep = Math.PI * 1.44;
	for (let i = 0; i <= 40; i++) {
		const a = start + (sweep * i) / 40,
			s = Math.sin(a),
			c = Math.cos(a);
		const r = i % 4 ? 72 : 62;
		path(
			ctx,
			[
				[r * c, r * s],
				[78 * c, 78 * s],
			],
			i > 32 ? "#FF694D" : i % 4 ? "#7786A3" : white,
			i % 4 ? 1.7 : 3.3,
		);
	}
	const angle = start + sweep * clamp(rpm / max) + 0.012 * Math.sin(48 * time);
	const x = Math.cos(angle),
		y = Math.sin(angle);
	path(
		ctx,
		[
			[x * 70, y * 70],
			[-x * 10 - y * 5, -y * 10 + x * 5],
			[-x * 10 + y * 5, -y * 10 - x * 5],
		],
		"#FF6045",
	);
	circle(ctx, 0, 0, 8, gold);
	circle(ctx, 0, 0, 4, ink);
	rect(ctx, -51, 20, 102, 31, ink, 6);
	type(ctx, pixel, String(Math.round(rpm)), 0, 34, pixel ? 19 : 26, gold, 97);
	type(ctx, pixel, unit, 0, 60, pixel ? 10 : 14, "#D7E3FF", 92);
	ctx.restore();
}
function backdrop(ctx: Pen, pixel: boolean) {
	const gradient = ctx.createRadialGradient(350, 550, 60, 355, 615, 767);
	gradient.addColorStop(0, pixel ? "#31365E" : "#123C4B");
	gradient.addColorStop(1, pixel ? "#0B0B20" : "#06141D");
	rect(ctx, 0, 0, 720, 1280, gradient);
	for (let i = 0; i < 32; i++) {
		rect(ctx, 0, i * 42, 720, 1, "#DAEDFF0C");
		rect(ctx, i * 42, 0, 1, 1280, "#DAEDFF0C");
	}
	for (let i = -12; i <= 12; i++) {
		path(
			ctx,
			[
				[360 + i * 38, 803],
				[360 + i * 121, 1280],
			],
			"#7282DC2E",
			1.3,
		);
	}
	for (let i = 0; i < 10; i++) {
		rect(ctx, 0, 803 + 6 * i * i, 720, 1.4, "#7388DE2B");
	}
	for (let i = 0; i < 3; i++) {
		ctx.beginPath();
		ctx.arc(350, 595, 326 + i * 11, 0.72 * Math.PI, 1.26 * Math.PI);
		ctx.strokeStyle = "#B6DBFF23";
		ctx.lineWidth = 1;
		ctx.stroke();
	}
}

function engine(
	ctx: Pen,
	state: EngineState,
	time: number,
	view: Rotary["cues"][number]["view"],
	pixel: boolean,
	fps: number,
	x: number,
	scale: number,
	tilt: number,
	phase: number,
) {
	ctx.save();
	ctx.translate(x - tilt * 62, 595);
	const shake = clamp(state.rpm / 9000) * ease(1 / state.slowdown);
	ctx.translate(shake * Math.sin(time * 51) * 2, shake * Math.cos(time * 47) * 2);
	ctx.scale(scale, scale);
	ctx.transform(1 - tilt * 0.23, 0.092 * tilt, 0, 1, 0, 0);
	ctx.lineJoin = "round";
	ctx.lineCap = "round";
	const foot = tilt * 30;
	rect(ctx, -94 + foot, 152, 188, 12, "#394A66", 4);
	rect(ctx, -99 + foot, 163, 198, 7, ink, 3);
	for (const sign of [-1, 1]) {
		const x = sign * 61 + foot;
		path(
			ctx,
			[
				[x - 9, 127],
				[x, 157],
				[x + 10, 127],
			],
			"#5E7899",
			9,
		);
	}
	casing(ctx, tilt, pixel);
	ports(ctx, tilt, time, shake);
	rotaryMotion(ctx, state.cycle + phase, time, view, pixel, state.rpm / state.slowdown, fps);
	ctx.restore();
}
function drawHardware(
	ctx: Pen,
	state: EngineState,
	time: number,
	view: Rotary["cues"][number]["view"],
	pixel: boolean,
	fps: number,
	zoom: number,
	tilt: number,
) {
	if (view === "pair") {
		engine(ctx, state, time, view, pixel, fps, 196, 1.11, 0, 0);
		engine(ctx, state, time, view, pixel, fps, 524, 1.11, 0, 1 / 6);
	} else {
		engine(ctx, state, time, view, pixel, fps, 350, 2.025 * zoom, tilt, 0);
	}
}

function title(
	ctx: Pen,
	page: Rotary,
	cue: Rotary["cues"][number],
	pixel: boolean,
	words: (typeof strings)[keyof typeof strings],
	state: EngineState,
	time: number,
) {
	const fast = state.slowdown === 1;
	const tint = fast ? gold : cyan;
	const slow = String(state.slowdown);
	const label = fast ? words.real : words.slow + "  1/" + slow;
	const w = fast ? 205 : 286;
	rect(ctx, 40, 65, w, 47, tint, pixel ? 1 : 24);
	type(ctx, pixel, label, 40 + w / 2, 88, pixel ? 14 : 22, ink, w - 23);
	type(
		ctx,
		pixel,
		page.rotors === 1 ? words.single : words.pair,
		557,
		88,
		pixel ? 15 : 22,
		white,
		184,
	);
	rect(ctx, 42, 128, 611, 2, "#B2DCF843");
	const middle = cue.heading.length === 2 ? 206 : 197;
	ctx.save();
	const intro = ease((time - cue.at) / 0.24);
	ctx.translate(0, (1 - intro) * 10);
	if (pixel || (cue.zoom ?? 1) > 1.08) {
		const height = cue.heading.length === 2 ? 120 : 75;
		rect(
			ctx,
			34,
			middle - height / 2,
			622,
			height,
			pixel ? "#03041CFA" : "#081526F5",
			pixel ? 0 : 14,
		);
		rect(ctx, 34, middle - height / 2, 4, height, tint);
	}
	for (const [i, line] of cue.heading.entries()) {
		const y = middle + (i - (cue.heading.length - 1) / 2) * (pixel ? 51 : 58);
		type(ctx, pixel, line, 345, y, pixel ? 32 : 54, i ? tint : white, 577);
	}
	ctx.restore();
}

function info(
	ctx: Pen,
	cue: Rotary["cues"][number],
	page: Rotary,
	words: (typeof strings)[keyof typeof strings],
	state: EngineState,
	pixel: boolean,
	t: number,
) {
	const { view } = cue;
	const phase = fraction(state.cycle);
	const stage = Math.floor(phase * 4);
	if (view === "pair") {
		for (const [i, x] of [196, 524].entries()) {
			type(ctx, pixel, "0" + (i + 1), x, 355, 28, i === 0 ? cyan : gold, 90);
			for (let j = 0; j < 12; j++) {
				const lit = fraction(state.turns + 0.5 * i) < (j + 1) / 12;
				rect(ctx, x - 112 + j * 19, 815, 15, 12, lit ? (i === 0 ? cyan : gold) : "#476173");
			}
		}
	}
	if (view === "chambers") {
		for (const [i, caption] of words.phases.entries()) {
			const x = i === 0 || i === 3 ? 116 : 584;
			const y = i < 2 ? 375 : 804;
			rect(ctx, x - 108, y - 21, 216, 42, ink, pixel ? 0 : 9);
			rect(ctx, x - 106, y + 18, 212, 3, stages[i]);
			type(ctx, pixel, caption, x, y - 1, pixel ? 15 : 22, stages[i], 196);
		}
	}
	rect(ctx, 31, 932, 632, 210, "#070E20EA", pixel ? 0 : 29);
	rect(ctx, 46, 934, 599, 2, "#9DB4D660");
	if (view === "cycle") {
		type(
			ctx,
			pixel,
			"0" + (stage + 1) + "   " + words.phases[stage],
			246,
			984,
			pixel ? 23 : 35,
			stages[stage],
			387,
		);
		for (let i = 0; i < 4; i++) {
			const p = clamp(phase * 4 - i);
			rect(ctx, 55 + i * 96, 1019, 88, 10, "#303F57", 3);
			if (p > 0) {
				rect(ctx, 55 + i * 96, 1019, 88 * p, 10, stages[i], 3);
			}
		}
	} else if (view === "gears") {
		type(ctx, pixel, "1  :  3", 245, 989, pixel ? 40 : 58, gold, 376);
	} else {
		const rate = state.combustionsPerSecond;
		const number = String(Math.round(rate * 10) / 10);
		type(
			ctx,
			pixel,
			page.language === "fr" ? number.replace(".", ",") : number,
			245,
			982,
			pixel ? 38 : 55,
			gold,
			350,
		);
		type(ctx, pixel, words.count, 245, 1028, pixel ? 17 : 23, "#BBCCE9", 368);
	}
	dial(ctx, pixel, state.rpm, words.speed, t);
	const detail = cue.detail ?? [words.motor];
	for (const [i, line] of detail.entries()) {
		type(
			ctx,
			pixel,
			line,
			244,
			1087 + (i - (detail.length - 1) / 2) * 31,
			pixel ? 16 : 24,
			white,
			383,
		);
	}
}

export function drawRotary(ctx: Pen, page: Rotary, time: number, seconds: number, fps: number) {
	const index = page.cues.findLastIndex((cue) => cue.at <= time);
	const cue = page.cues[index];
	const last = page.cues[Math.max(0, index - 1)];
	const move = ease((time - cue.at) / 0.6);
	const zoom = (last.zoom ?? 1) * (1 - move) + (cue.zoom ?? 1) * move;
	const tilt = (last.tilt ?? 0) * (1 - move) + (cue.tilt ?? 0) * move;
	const pixel = page.style === "pixel",
		words = strings[page.language];
	const state = engineState(page, time);
	backdrop(ctx, pixel);
	drawHardware(ctx, state, time, cue.view, pixel, fps, zoom, tilt);
	title(ctx, page, cue, pixel, words, state, time);
	info(ctx, cue, page, words, state, pixel, time);
	rect(ctx, 51, 1176, 591, 4, "#B2DCF82B");
	rect(ctx, 51, 1176, (591 * time) / seconds, 4, cyan);
}
