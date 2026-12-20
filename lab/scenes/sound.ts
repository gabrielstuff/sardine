import type { Pen } from "../domain/surface.ts";
import type { Note } from "../domain/scene.ts";
import {
	tau,
	cream,
	mint,
	rect,
	circle,
	path,
	drawText,
	tag,
	header,
	caption,
} from "../domain/drawing.ts";

import { midiFrequency } from "../domain/music.ts";
const keyboard: Array<[string, number]> = [
	["A3", 57],
	["B3", 59],
	["A4", 69],
	["B4", 71],
	["A5", 81],
];
const melody = [0, 2, 4, 2].map((index) => keyboard[index]);
const { sin, floor } = Math;
const episode = "06";

function drawOctave(context: Pen, time: number, section: number) {
	const paper = "#f5f6ef",
		violet = "#5136cc",
		slate = "#1f2c39";
	rect(context, 0, 0, 720, 1280, paper);
	header(context, episode, "SOUND LAB", time, slate);
	drawText(
		context,
		["A single key", "An octave up", "Higher again", "Back to A"][section],
		42,
		190,
		75,
		slate,
	);
	tag(context, "SINE WAVE   /   10 MILLISECONDS", 48, 270, violet);
	const hz = midiFrequency(melody[section][1]);
	rect(context, 43, 330, 607, 340, slate, 20);
	for (let i = 1; i < 10; i++) {
		rect(context, 46 + i * 60, 340, 1, 320, "#415064");
	}
	for (let i = 1; i < 6; i++) {
		rect(context, 50, 335 + i * 54, 592, 1, "#415064");
	}
	const coords: Array<[number, number]> = [];
	for (let i = 0; i <= 590; i++) {
		coords.push([52 + i, 497 - 115 * sin(tau * ((hz * 0.01 * i) / 590 - time * 0.4))]);
	}
	path(context, coords, mint, 5);
	circle(context, ...coords[floor(((time % 3) * 590) / 3)], 10, cream);
	drawText(context, hz + " Hz", 44, 748, 86, violet);
	const key = keyboard.indexOf(melody[section]);
	for (let i = 0; i < keyboard.length; i++) {
		const dy = i === key ? 10 : 0;
		rect(context, 46 + 121 * i, 830, 110, 142, slate, 12);
		rect(context, 46 + 121 * i, 818 + dy, 110, 140, i === key ? violet : "#e2e4dc", 12);
		drawText(
			context,
			keyboard[i][0],
			102 + 121 * i,
			900 + dy,
			35,
			i === key ? cream : slate,
			"center",
		);
	}
	caption(
		context,
		[
			"A3 vibrates 220 times a second.",
			"Double the frequency for A4.",
			"Double it again for A5.",
			"Each octave doubles frequency.",
		][section],
		time,
		slate,
		cream,
	);
}

function playOctave(note: Note, section: number) {
	note(0, melody[section][1], 0.29, 2.95, 0.36);
}
export default {
	title: "A single key",
	style: "Signal diagram",
	episode,
	draw: drawOctave,
	music: playOctave,
};
