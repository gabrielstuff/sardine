import type { Scene } from "../domain/scene.ts";
import type { Pen } from "../domain/surface.ts";
import {
	ease,
	seededRandom,
	cream,
	mint,
	rect,
	path,
	drawText,
	tag,
	gradient,
	header,
	caption,
} from "../domain/drawing.ts";
import { arpeggio } from "../domain/music.ts";
const { sin, cos, round, floor } = Math;
const episode = "03";

function drawDive(context: Pen, time: number, section: number) {
	context.save();
	context.scale(4, 4);
	rect(
		context,
		0,
		0,
		180,
		320,
		gradient(context, (-60 * time) / 3, 320, ["#37d9bf", "#146894", "#0a214c", "#030d29"]),
	);
	for (let k = 0; k < 8; k++) {
		const x = k * 37 - 60 + round(5 * sin(time + k));
		path(
			context,
			[
				[x, 0],
				[x + 10, 0],
				[x - 24, 215],
				[x - 52, 215],
			],
			"#8affec0d",
		);
	}
	for (let i = 0; i < 108; i++) {
		const y = floor((seededRandom(301 + i) * 330 + 1000 - time * (3 + seededRandom(i) * 11)) % 330);
		rect(context, floor(seededRandom(i * 6) * 180), y, 1, 1, i % 3 ? "#8cd4ce" : "#d4f7cd");
	}
	for (let layer = 0; layer < 3; layer++) {
		for (let x = 0; x < 180; x += 2) {
			const n = x + floor(time * (layer + 1) * 5) * 2;
			const y = round(
				203 + layer * 26 + sin(n * 0.06) * 13 + cos(n * 0.13) * 8 + seededRandom(n) * 4,
			);
			rect(context, x, y, 2, 320, ["#10466d", "#092949", "#041531"][layer]);
			if (n % 22 === 0) {
				for (let j = 0; j < 18; j++) {
					rect(
						context,
						x + round(sin(time + j * 0.31) * 2),
						y - j,
						2,
						2,
						["#1b5779", "#116071", "#0e354b"][layer],
					);
				}
			}
		}
	}
	for (let j = 0; j < 4; j++) {
		const x = round(201 + j * 64 - time * 25),
			y = round(129 + 27 * sin(time * 1.6 + j * 2) + j * 13);
		const color = j % 2 ? "#ff8b89" : "#ba94f7";
		for (let i = 0; i < 5; i++) {
			for (let k = 0; k < 13; k++) {
				rect(context, x - 8 + i * 4 + round(1.7 * sin(time * 4 + i + k * 0.4)), y + k, 1, 2, color);
			}
		}
		rect(context, x - 10, y - 4, 21, 5, color);
		rect(context, x - 8, y - 7, 17, 5, color);
		rect(context, x - 5, y - 9, 11, 4, color);
		rect(context, x - 5, y - 7, 5, 2, "#ffe7ca");
	}
	const x = round(58 + 15 * sin(time * 0.81)),
		y = round(137 + 35 * ease(time / 6) + sin(time * 2) * 4);
	context.translate(x, y);
	path(
		context,
		[
			[23, -1],
			[94, -25],
			[106, 16],
			[22, 4],
		],
		"#fff2ac2b",
	);
	for (let i = 0; i < 8; i++) {
		const n = (time * 14 + 4 * i) % 32;
		rect(context, -31 - floor(n), round(-n * 0.68 + 5 * sin(n + i)), 2, 2, "#b5eadc");
	}
	rect(context, -28, -7, 11, 14, "#ee503e");
	rect(context, -31, -round(7 * cos(time * 16)), 3, round(14 * cos(time * 16)), "#ffc043");
	rect(context, -11, -19, 18, 8, "#f16536");
	rect(context, -7, -24, 3, 7, "#ffcc42");
	rect(context, -7, -24, 9, 3, "#ffcc42");
	rect(context, -18, -12, 34, 25, "#ba3927");
	rect(context, -23, -8, 45, 17, "#e16023");
	rect(context, -18, -11, 35, 19, "#ffa329");
	rect(context, -21, -7, 42, 11, "#ffcf4d");
	rect(context, -14, -9, 16, 2, "#fff9a7");
	rect(context, -12, 13, 24, 2, "#ef6e21");
	rect(context, 22, -3, 3, 7, "#fff9bc");
	for (let i = 0; i < 3; i++) {
		const px = -11 + 11 * i;
		rect(context, px - 4, -4, 9, 9, "#983a29");
		rect(context, px - 3, -3, 7, 7, "#073c5e");
		rect(context, px - 2, -2, 4, 3, "#abdcd9");
		rect(context, px + 1, 1, 2, 2, "#218eaf");
	}
	context.restore();
	header(context, episode, "DIVE LOG", time, cream);
	drawText(
		context,
		["Into the blue", "Drift lights", "The crossing", "Safe passage"][section],
		43,
		182,
		73,
		cream,
	);
	tag(
		context,
		"DEPTH   " + String(round(240 * ease(time / 11))).padStart(3, "0") + " M",
		49,
		258,
		mint,
	);
	caption(
		context,
		[
			"We dive before sunrise.",
			"The drifting lights have arms.",
			"We pass beneath the swarm.",
			"At 240 m, the way is clear.",
		][section],
		time,
	);
}

export default {
	acceleratedCanvasMinWidth: 1080,
	title: "Into the blue",
	style: "Pixel story",
	episode,
	draw: drawDive,
	music: arpeggio({ rootMidi: 48, stride: 3 }),
} satisfies Scene;
