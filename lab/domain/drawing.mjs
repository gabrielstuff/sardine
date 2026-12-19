import { sectionCount, authoredSectionSeconds } from "./render-settings.mjs";
const { sin, PI, floor, max, min } = Math;
export const tau = 2 * PI;
export const clamp = (time) => max(0, min(1, time));
export function ease(time) {
	const u = clamp(time);
	return u * u * (3 - 2 * u);
}
export const seededRandom = (n) => {
	const s = sin(n * 124.631 + 22.34) * 9845.23;
	return s - floor(s);
};
export const cream = "#fff5da",
	mint = "#91ffcf",
	red = "#ff532f",
	ink = "#101c2a";
export function rect(context, x, y, w, h, fill, r = 0) {
	context.fillStyle = fill;
	if (!r) {
		context.fillRect(x, y, w, h);
		return;
	}
	context.beginPath();
	context.roundRect(x, y, w, h, r);
	context.fill();
}
export function circle(context, x, y, r, fill) {
	context.fillStyle = fill;
	context.beginPath();
	context.arc(x, y, r, 0, tau);
	context.fill();
}
export function path(context, points, color, width = 0) {
	context.beginPath();
	for (const [x, y] of points) {
		context.lineTo(x, y);
	}
	if (width) {
		context.strokeStyle = color;
		context.lineWidth = width;
		context.stroke();
	} else {
		context.closePath();
		context.fillStyle = color;
		context.fill();
	}
}
export function drawText(
	context,
	value,
	x,
	y,
	size,
	color,
	align = "left",
	weight = 800,
	mono = false,
	fit = 630,
) {
	context.fillStyle = color;
	context.font =
		weight +
		" " +
		size +
		"px " +
		(mono ? '"DejaVu Sans Mono", monospace' : 'Arial, "DejaVu Sans", sans-serif');
	context.textAlign = align;
	context.textBaseline = "middle";
	context.fillText(String(value), x, y, fit);
}
export function tag(context, value, x, y, color, align = "left") {
	drawText(context, value, x, y, 20, color, align, 600, true);
}
export function gradient(context, y, bottom, colors) {
	const g = context.createLinearGradient(0, y, 0, bottom);
	colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
	return g;
}
export function header(context, id, section, time, color) {
	tag(context, "SARDINE   /   " + id, 44, 65, color);
	tag(context, section, 657, 65, color, "right");
	rect(context, 44, 98, 613, 2, color + "4d");
	rect(context, 44, 97, (613 * time) / (sectionCount * authoredSectionSeconds), 4, color);
}
export function caption(context, text, time, bg = cream, fg = ink) {
	const y = 1053 + 12 * (1 - ease((time % authoredSectionSeconds) * 6));
	rect(context, 42, y - 43, 596, 86, bg, 12);
	drawText(context, text, 340, y, 34, fg, "center", 700, false, 556);
}
