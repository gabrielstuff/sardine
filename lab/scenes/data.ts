import type { Pen } from "../domain/surface.ts";
import { tau, ease, ink, rect, drawText, tag, header, caption } from "../domain/drawing.ts";
import { arpeggio } from "../domain/music.ts";
const { PI } = Math;
const episode = "02";

const durations = [103.361, 41.701, 40.061, 108.541, 34.781, 35.841, 57.121, 5.941, 24.021, 44.821];
const total = durations.reduce((sum, duration) => sum + duration, 0);
const order = durations.map((_, index) => index).sort((a, b) => durations[b] - durations[a]);
const longestPair = durations[order[0]] + durations[order[1]];

function drawDurationChart(context: Pen, time: number, section: number) {
	const ocean = "#006f62",
		paper = "#f6f2e7",
		brick = "#cd3b20";
	rect(context, 0, 0, 720, 1280, paper);
	header(context, episode, "DATA   /   RUNTIME", time, ink);
	drawText(
		context,
		["Ten Shorts", "Rank by length", "Two outliers", "Their share"][section],
		41,
		180,
		69,
		ink,
	);

	if (section < 3) {
		tag(context, "SECONDS", 47, 282, ocean);
		for (let j = 0; j <= 4; j++) {
			const x = 96 + 118 * j;
			rect(context, x, 322, 1, 577, "#d1d1c7");
			tag(context, j * 30, x, 307, ink, "center");
		}
		durations.forEach((len, i) => {
			const r = ease((time - 3 - i * 0.06) / 1.16);
			const y = 358 + 57 * (i + (order.indexOf(i) - i) * r);
			const w = ((len * 118) / 30) * ease((time - i * 0.075) / 1.22);
			const hot = len > 100;
			const a = hot ? brick : ocean;
			context.globalAlpha = hot ? 1 : 1 - 0.73 * ease((time - 6) / 0.55);
			rect(context, 96, y - 17, w, 34, a, 3);
			if (r === 0 || r === 1) {
				tag(context, String(i + 1).padStart(2, "0"), 44, y, ink);
				if (w > 12) {
					tag(context, len.toFixed(1), 106 + w, y, ink);
				}
			}
			context.globalAlpha = 1;
		});
		drawText(
			context,
			section === 2
				? longestPair.toFixed(1) + " seconds combined"
				: total.toFixed(1) + " seconds in total",
			47,
			959,
			40,
			section === 2 ? brick : ink,
		);
	} else {
		const progress = ease((time - 9) / 1.15);
		const share = longestPair / total;
		context.lineWidth = 88;
		for (const [start, end, color] of [
			[0, 1, ocean],
			[0, progress * share, brick],
		] as const) {
			context.beginPath();
			context.arc(349, 581, 221, -PI / 2 + start * tau, -PI / 2 + end * tau);
			context.strokeStyle = color;
			context.stroke();
		}
		drawText(context, (100 * share * progress).toFixed(1) + "%", 349, 565, 92, ink, "center");
		tag(context, "OF ALL SECONDS", 349, 642, ocean, "center");
		rect(context, 72, 914, 24, 24, brick);
		tag(context, "LONGEST TWO", 114, 926, ink);
		rect(context, 352, 914, 24, 24, ocean);
		tag(context, "OTHER EIGHT", 394, 926, ink);
	}
	caption(
		context,
		[
			"How long are these ten clips?",
			"Sort the clips by duration.",
			"Only two exceed 100 seconds.",
			"They take " + ((100 * longestPair) / total).toFixed(1) + "% of the time.",
		][section],
		time,
		ink,
		paper,
	);
}

export default {
	title: "Ten Shorts",
	style: "Data story",
	episode,
	draw: drawDurationChart,
	music: arpeggio({ rootMidi: 55, stride: 2 }),
};
