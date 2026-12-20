import type { Pen } from "../domain/surface.ts";
import { ease, cream, red, rect, circle, drawText, header, caption } from "../domain/drawing.ts";
import { arpeggio } from "../domain/music.ts";
const { floor } = Math;
const episode = "05";

function drawFrameRatePoster(context: Pen, time: number, section: number) {
	const u = time % 3;
	const rate = [24, 30, 60, 30][section];
	const paper = [red, cream, "#d4f350", "#16151b"][section],
		fg = section === 3 ? cream : "#16151b";
	rect(context, 0, 0, 720, 1280, paper);
	header(context, episode, "MOTION DESIGN", time, fg);
	drawText(context, "ONE SECOND", 40, 182, 78, fg);
	const phase = floor(u * rate) / rate;
	for (let row = 0; row < 3; row++) {
		const count = rate / 3;
		for (let i = 0; i < count; i++) {
			const w = 610 / count;
			const on = (i + row * count) / rate <= u % 1;
			rect(context, 44 + i * w, 270 + row * 70, w - 5, 61, on ? fg : fg + "26", 4);
			if (on && w > 40) {
				drawText(
					context,
					1 + i + row * count,
					44 + i * w + w / 2 - 2,
					301 + row * 70,
					24,
					paper,
					"center",
					700,
					true,
				);
			}
		}
	}
	context.save();
	context.translate(354, 662 + 19 * (1 - ease(u * 3.1)));
	context.rotate(-0.07 + 0.07 * ease(u * 0.57));
	drawText(context, String(rate), 0, 0, 394, fg, "center", 900);
	context.restore();
	drawText(context, "FRAMES / SECOND", 351, 881, 49, fg, "center", 800, true);
	rect(context, 51, 962, 591, 4, fg);
	circle(context, 72 + (phase % 1) * 554, 964, 23, fg);
	caption(
		context,
		[
			"Cut one second into 24 frames.",
			"Now give it 30 frames.",
			"Double that count to 60.",
			"This film plays at 30 fps.",
		][section],
		time,
		fg,
		paper,
	);
}

export default {
	title: "One second",
	style: "Kinetic type",
	episode,
	draw: drawFrameRatePoster,
	music: arpeggio({ rootMidi: 53, stride: 5 }),
};
