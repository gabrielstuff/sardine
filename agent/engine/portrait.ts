import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import type { Layout } from "../domain/composition.ts";
import { createCanvas } from "./canvas.ts";
import { rect, ease, circle } from "../../lab/domain/drawing.ts";

const ink = "#20172F";
const paper = "#FFF9F2";
const pink = "#ED3673";

function font(ctx: Pen, size: number, weight = 800) {
	ctx.font = weight + " " + size + "px Jakarta" + weight;
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
}
function text(
	ctx: Pen,
	copy: string,
	x: number,
	y: number,
	size: number,
	color: string,
	limit = 620,
	weight = 800,
) {
	font(ctx, size, weight);
	ctx.fillStyle = color;
	ctx.fillText(copy, x, y + size * 0.36, limit);
}
function lines(
	ctx: Pen,
	heading: Array<string>,
	y: number,
	size: number,
	step: number,
	boxed = false,
) {
	const center = (heading.length - 1) / 2;
	for (const [index, line] of heading.entries()) {
		const row = y + (index - center) * step;
		if (boxed) {
			font(ctx, size);
			const width = Math.min(620, ctx.measureText(line).width) + 28;
			rect(ctx, 360 - width / 2, row - step / 2 - 2, width, step + 4, "#FFFEFD", 9);
		}
		text(ctx, line, 360, row, size, ink);
	}
}
function gradient(ctx: Pen, x: number, width: number, from: string, to: string) {
	const fill = ctx.createLinearGradient(x, 0, x + width, 0);
	fill.addColorStop(0, from);
	fill.addColorStop(1, to);
	return fill;
}
function action(ctx: Pen, label: string, y: number) {
	font(ctx, 40);
	const width = Math.min(ctx.measureText(label).width + 86, 580);
	ctx.save();
	ctx.shadowColor = "#AC274C46";
	ctx.shadowBlur = 20;
	ctx.shadowOffsetY = 9;
	rect(
		ctx,
		360 - width / 2,
		y - 39,
		width,
		78,
		gradient(ctx, 360 - width / 2, width, "#C71568", "#D54220"),
		39,
	);
	ctx.restore();
	text(ctx, label, 360, y - 2, 40, "#FFFFFF", width - 48);
}
function makeBackdrop() {
	const canvas = createCanvas(450, 800);
	const ctx = canvas.getContext("2d");
	rect(ctx, 0, 0, 450, 800, "#F7F1F1");
	for (const [x, y, r, color] of [
		[17, 292, 225, "#F6CBBB"],
		[408, 487, 235, "#F2B9E5"],
		[70, 745, 250, "#BED4F8"],
	] as const) {
		const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
		glow.addColorStop(0, color);
		glow.addColorStop(1, color + "00");
		rect(ctx, 0, 0, 450, 800, glow);
	}
	return canvas;
}
let backdrop: ReturnType<typeof makeBackdrop> | undefined;

function sparkle(ctx: Pen, x: number, y: number, r: number, angle: number, fill: string) {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(angle);
	ctx.beginPath();
	ctx.moveTo(0, -r);
	for (let i = 0; i < 4; i++) {
		ctx.bezierCurveTo(r * 0.14, -r * 0.23, r * 0.2, -r * 0.16, r, 0);
		ctx.rotate(Math.PI / 2);
	}
	ctx.fillStyle = fill;
	ctx.fill();
	ctx.restore();
}
export function brandMark(ctx: Pen, brand: string, time: number) {
	const coral = gradient(ctx, 47, 51, pink, "#FF7F47");
	circle(ctx, 74, 114, 25, coral);
	sparkle(ctx, 74, 114, 19, Math.sin(time * 1.2) * 0.23, "#FFFFFF");
	font(ctx, 30);
	ctx.fillStyle = ink;
	ctx.textAlign = "left";
	ctx.fillText(brand, 110, 125, 285);
}
function pastel(ctx: Pen, time: number) {
	backdrop ??= makeBackdrop();
	ctx.drawImage(
		backdrop,
		-34 + Math.sin(time * 0.49) * 18,
		-52 + Math.cos(time * 0.41) * 21,
		788,
		1400,
	);
}
function pastelEndCard(ctx: Pen, end: Layout<"ranking">["endCard"], time: number, footer: string) {
	if (end && time >= end.at) {
		ctx.save();
		const progress = ease((time - end.at) / 0.38);
		ctx.globalAlpha = progress;
		ctx.translate(0, 30 * (1 - progress));
		lines(ctx, end.heading, 530, 48, 59);
		text(ctx, end.detail, 360, 635, 28, ink, 610, 600);
		action(ctx, end.action, 712);
		text(ctx, footer, 360, 795, 25, ink, 525, 600);
		ctx.restore();
		return true;
	}
	return false;
}
function sourceTag(ctx: Pen, source: string, y: number) {
	font(ctx, 19, 600);
	const sourceWidth = Math.min(633, ctx.measureText(source).width + 32);
	rect(ctx, 360 - sourceWidth / 2, y - 19, sourceWidth, 40, "#352939DF", 8);
	text(ctx, source, 360, y, 19, "#FFFFFF", sourceWidth - 20, 600);
}
export {
	ink,
	paper,
	pink,
	font,
	text,
	lines,
	gradient,
	action,
	pastel,
	pastelEndCard,
	sourceTag,
	sparkle,
};
