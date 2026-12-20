import type { Pen } from "../domain/surface.ts";
import {
	tau,
	clamp,
	seededRandom,
	cream,
	rect,
	circle,
	path,
	drawText,
	tag,
	gradient,
	header,
	caption,
} from "../domain/drawing.ts";
import { arpeggio } from "../domain/music.ts";
const { sin, cos, PI, round } = Math;
const episode = "04";

function drawEngineCycle(context: Pen, time: number, section: number) {
	const bg = "#101617",
		gold = "#ffbe57",
		steel = "#92aaaf";
	rect(context, 0, 0, 720, 1280, bg);
	for (let i = 0; i < 720; i += 32) {
		for (let y = 128; y < 1030; y += 32) {
			rect(context, i, y, 2, 2, "#293839");
		}
	}
	header(context, episode, "ENGINE  /  CUTAWAY", time, steel);
	drawText(context, ["Intake", "Compression", "Power", "Exhaust"][section], 43, 192, 83, cream);
	tag(context, "STROKE   0" + (section + 1) + "  /  04", 49, 264, gold);
	tag(context, round(60 * time) + "°", 654, 264, cream, "right");
	const crankAngle = (time * PI) / 3,
		crankX = 350 + 107 * sin(crankAngle),
		crankY = 812 - 107 * cos(crankAngle);
	const piston = crankY - Math.sqrt(255 ** 2 - (crankX - 350) ** 2);
	const top = piston - 32;
	const gas = ["#63cfea", "#68cdf8", "#ff9234", "#d88f69"][section];
	rect(context, 210, 346, 280, top - 346, gradient(context, 346, top, [gas + "cc", gas + "20"]));
	for (let k = 0; k < 64; k++) {
		const x = 217 + ((seededRandom(k) * 271 + sin(time + k) * 4) % 267),
			f = (seededRandom(k + 40) + time * 0.19) % 1;
		circle(context, x, 352 + f * (top - 363), section === 2 ? 3 : 2, gas);
	}
	for (const s of [-1, 1]) {
		const x = 350 + 154 * s,
			center = 350 + 89 * s;
		const open = (s < 0 && section === 0) || (s > 0 && section === 3);
		const lift = open ? 24 * sin(((time % 3) * PI) / 3) : 0;
		rect(context, x - 14, 339, 28, 352, steel);
		rect(context, x - 8, 342, 6, 340, "#4c646a");
		path(
			context,
			[
				[x + 104 * s, 307],
				[center, 307],
				[center, 338],
			],
			"#71909a",
			44,
		);
		path(
			context,
			[
				[x + 104 * s, 307],
				[center, 307],
				[center, 338],
			],
			bg,
			33,
		);
		rect(context, center - 5, 283 + lift, 10, 57, cream);
		rect(context, center - 30, 333 + lift, 60, 13, cream, 4);
		if (open) {
			for (let k = 0; k < 6; k++) {
				const f = (k / 6 + time * 0.8) % 1;
				path(
					context,
					[
						[center - 5 + f * 165, 300],
						[center + 7 + f * 165, 307],
						[center - 5 + f * 165, 314],
					].map(([xx, yy]) => [xx - (s < 0 ? 165 : 0), yy]),
					gas,
					3,
				);
			}
		}
	}
	rect(context, 336, 298, 28, 50, cream, 5);
	rect(context, 344, 345, 12, 16, steel);
	if (time >= 5.96 && time < 6.65) {
		context.globalAlpha = clamp((6.65 - time) * 1.6);
		for (let i = 0; i < 17; i++) {
			const sparkAngle = (i * tau) / 17;
			path(
				context,
				[
					[350, 365],
					[350 + cos(sparkAngle) * (20 + seededRandom(i) * 100), 365 + sin(sparkAngle) * 21],
				],
				"#fff898",
				5,
			);
		}
		context.globalAlpha = 1;
	}
	for (const r of [132, 126, 108, 103]) {
		circle(context, 350, 812, r, r === 132 || r === 108 ? "#466164" : bg);
	}
	path(
		context,
		[
			[350, 812],
			[crankX, crankY],
		],
		"#4f676a",
		58,
	);
	circle(context, 350, 812, 26, steel);
	circle(context, 350, 812, 12, bg);
	path(
		context,
		[
			[350, piston],
			[crankX, crankY],
		],
		"#41565b",
		34,
	);
	path(
		context,
		[
			[350, piston],
			[crankX, crankY],
		],
		"#acc0bb",
		17,
	);
	circle(context, crankX, crankY, 30, steel);
	circle(context, crankX, crankY, 19, bg);
	circle(context, crankX, crankY, 9, gold);
	rect(context, 214, top, 272, 69, gradient(context, top, top + 69, [cream, "#6e8587"]), 6);
	for (let j = 0; j < 3; j++) {
		rect(context, 214, top + 8 + j * 7, 272, 3, "#122022");
	}
	circle(context, 350, piston + 8, 18, "#41565b");
	circle(context, 350, piston + 8, 9, cream);
	tag(context, "TWO CRANKSHAFT TURNS", 350, 978, steel, "center");
	caption(
		context,
		[
			"The piston draws in the mixture.",
			"The piston compresses it.",
			"The hot gas pushes down.",
			"The piston expels exhaust.",
		][section],
		time,
		gold,
		bg,
	);
}

export default {
	title: "Four strokes",
	style: "Mechanical cutaway",
	episode,
	draw: drawEngineCycle,
	music: arpeggio({ rootMidi: 43, stride: 4, offbeatDrum: true }),
};
