import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import type { Layout } from "../domain/composition.ts";
type Percentages = Layout<"percentages">;
type Chart = Exclude<Percentages, { layout: "grid" }>;
import { drawGrid } from "./grid.ts";
import { rect, circle, clamp, ease } from "../../lab/domain/drawing.ts";
import {
	brandMark,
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
} from "./portrait.ts";

function roll(
	ctx: Pen,
	entry: Chart["entries"][number],
	previous: Chart["entries"][number] | undefined,
	elapsed: number,
	duration: number,
) {
	const size = 170;
	const step = 188;
	const digits = String(entry.value);
	const progress = clamp(elapsed / Math.min(duration * 0.72, previous ? 2 : 4));
	const places = digits.length;
	const width = places * 105 + 177;
	const color =
		entry.value < 35
			? "#F09049"
			: entry.value < 54
				? "#F5D251"
				: entry.value < 90
					? "#9DDE87"
					: "#50C580";
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 546, 720, step);
	ctx.clip();
	font(ctx, size);
	ctx.lineWidth = 11;
	ctx.lineJoin = "round";
	ctx.strokeStyle = "#190F1D";
	ctx.fillStyle = color;
	function digit(char: string, x: number, y: number) {
		ctx.strokeText(char, x, y, char === "%" ? 160 : 103);
		ctx.fillText(char, x, y, char === "%" ? 160 : 103);
	}
	for (let index = 0; index < places; index++) {
		// Reveal only the supplied estimate. An intermediate frame must never
		// associate an invented percentage with a different label.
		const x = 360 - width / 2 + 53 + index * 105;
		const delay = places === 1 ? 0 : (index / (places - 1)) * 0.4;
		const reveal = ease((progress - 0.2 - delay) / 0.4);
		const bounce = Math.sin(progress * Math.PI * 4 + index) * 9 * (1 - reveal);
		if (reveal < 1) {
			ctx.fillStyle = "#F16968";
			digit("?", x, 701 - reveal * step + bounce);
		}
		if (reveal > 0) {
			ctx.fillStyle = color;
			digit(digits[index], x, 701 + (1 - reveal) * step);
		}
	}
	ctx.fillStyle = progress < 0.5 ? "#F16968" : color;
	digit("%", 360 + width / 2 - 79, 701);
	ctx.restore();
}

function counter(ctx: Pen, data: Chart, time: number, index: number, duration: number) {
	pastel(ctx, time);
	const end = data.endCard;
	if (pastelEndCard(ctx, end, time, data.brand)) {
		return;
	}
	const entry = data.entries[index];
	const elapsed = time - entry.at;
	const next = data.entries[index + 1]?.at ?? end?.at ?? duration;
	ctx.save();
	if (end) {
		ctx.globalAlpha = ease((end.at - time) / 0.22);
	}
	lines(ctx, data.heading, 239, 34, 47, true);
	if (data.context) {
		text(ctx, data.context, 360, 344, 26, ink);
	}
	const copy = [entry.label, data.suffix].filter(Boolean).join(" ");
	font(ctx, 36);
	const width = Math.min(620, ctx.measureText(copy).width + 38);
	rect(ctx, 360 - width / 2, 406, width, 55, "#18131D", 10);
	text(ctx, copy, 360, 432, 36, "#FFFFFF", width - 28);
	roll(ctx, entry, data.entries[index - 1], elapsed, next - entry.at);
	text(ctx, data.metric, 360, 772, 32, ink);
	sourceTag(ctx, data.source, 969);
	ctx.restore();
}

function graph(
	ctx: Pen,
	entries: Chart["entries"],
	index: number,
	time: number,
	closing: boolean | undefined,
) {
	const baseline = 924;
	const chartWidth = 564;
	const column = chartWidth / entries.length;
	const block = column * 0.65;
	const start = 336 - chartWidth / 2;
	const totalHeight = 178;
	for (const [i, entry] of entries.entries()) {
		const x = start + (i + 0.5) * column;
		const shown = i <= index;
		const selected = i === index && !closing;
		const progress = 1 - (1 - clamp((time - entry.at) / 0.6)) ** 3;
		const height = ((totalHeight * entry.value) / 100) * progress;
		const color = selected ? pink : ink;
		rect(ctx, x - block / 2, baseline - totalHeight, block, totalHeight, "#EEE7E4", 13);
		if (height > 0) {
			rect(ctx, x - block / 2, baseline - height, block, height, color, Math.min(13, height / 2));
		}
		if (shown) {
			ctx.save();
			ctx.globalAlpha = ease((time - entry.at) / 0.37);
			text(
				ctx,
				entry.value + " %",
				x,
				baseline - height - 25,
				27,
				selected ? "#BD1750" : ink,
				column - 8,
			);
			ctx.restore();
		}
		text(
			ctx,
			entry.label,
			x,
			baseline + 37,
			26,
			shown ? ink : "#7A7077",
			column - 10,
			selected ? 800 : 600,
		);
		if (selected) {
			const w = column * 0.59;
			const p = ease((time - entry.at - 0.16) / 0.42);
			ctx.beginPath();
			ctx.moveTo(x - w / 2, baseline + 62);
			ctx.quadraticCurveTo(
				x - w / 2 + w * p * 0.5,
				baseline + 55,
				x - w / 2 + w * p,
				baseline + 60,
			);
			ctx.lineWidth = 5;
			ctx.lineCap = "round";
			ctx.strokeStyle = pink;
			ctx.stroke();
		}
	}
}
function chart(ctx: Pen, data: Chart, time: number, index: number, duration: number) {
	rect(ctx, 0, 0, 720, 1280, paper);
	// Subtle plotting grid around the editorial content.
	for (let x = 0; x < 720; x += 36) {
		for (let y = 0; y < 1280; y += 36) {
			circle(ctx, x + 17, y + 17, 1.3, "#34235215");
		}
	}
	const end = data.endCard;
	const entry = data.entries[index];
	const elapsed = time - entry.at;
	const closing = end && time >= end.at;
	const change = closing ? time - end.at : elapsed;
	const pop = Math.sin(Math.PI * clamp(change / 0.47)) * (1 - clamp(change / 0.47));
	const center = 336;
	brandMark(ctx, data.brand, time);
	const progress = clamp(time / duration);
	rect(ctx, 436, 110, 179, 8, "#E7DEDA", 4);
	if (progress > 0) {
		rect(ctx, 436, 110, 179 * progress, 8, gradient(ctx, 436, 179, pink, "#FF8142"), 4);
	}
	ctx.save();
	ctx.translate(center - 360, 0);
	lines(ctx, data.heading, 214, 55, 58);
	if (data.context) {
		text(ctx, data.context, 360, 283 + (data.heading.length - 1) * 25, 30, ink, 540, 600);
	}
	ctx.restore();
	if (closing) {
		ctx.save();
		const appear = ease(change / 0.32);
		ctx.globalAlpha = appear;
		ctx.translate(center - 360, 15 * (1 - appear));
		lines(ctx, end.heading, 402, 51, 56);
		text(ctx, end.detail, 360, 489, 27, ink, 565, 600);
		action(ctx, end.action, 566);
		sparkle(ctx, 600, 526, 24 + pop * 12, 0.18, pink);
		ctx.restore();
	} else {
		ctx.save();
		ctx.translate(center, 381 - 10 * pop + 6 * Math.sin(elapsed * 3));
		ctx.rotate(-0.048 + pop * 0.1);
		const grade = [entry.label, data.suffix].filter(Boolean).join(" ");
		font(ctx, 36);
		const width = Math.min(535, ctx.measureText(grade).width + 64);
		rect(ctx, -width / 2, -34, width, 68, "#FFDC52", 13);
		text(ctx, grade, 0, -3, 36, ink, width - 36);
		ctx.restore();
		ctx.save();
		const enter = index === 0 ? 1 : 1 - (1 - clamp(elapsed / 0.32)) ** 3;
		const leave = ease(1 - ((data.entries[index + 1]?.at ?? end?.at ?? duration) - time) / 0.18);
		ctx.globalAlpha = (0.28 + 0.72 * enter) * (1 - 0.88 * leave);
		ctx.translate(center, 535 + 20 * (1 - enter) - 13 * leave);
		ctx.scale(1 + pop * 0.07, 1 + pop * 0.07);
		const value = String(entry.value);
		const size = value.length === 3 ? 157 : 190;
		font(ctx, size);
		const numberWidth = ctx.measureText(value).width;
		const left = -(numberWidth + 113) / 2;
		ctx.fillStyle = ink;
		ctx.textAlign = "left";
		ctx.fillText(value, left, 64);
		text(ctx, "%", left + numberWidth + 58, 22, 104, "#C61854", 110);
		ctx.restore();
		sparkle(ctx, 572, 450, 23 + pop * 18, time * 0.35, pink);
		sparkle(ctx, 602, 484, 12 + pop * 5, -time * 0.4, "#F68D3B");
		sparkle(ctx, 110, 581, 16 + pop * 11, -time * 0.56, pink);
	}
	text(ctx, data.metric, center, 652, 28, ink, 560, 600);
	graph(ctx, data.entries, index, time, closing);
	rect(ctx, 57, 1006, 560, 1.5, "#20172F40");
	text(ctx, data.source, center, 1041, 21, "#554E5D", 566, 600);
}

export function drawPercentages(ctx: Pen, data: Percentages, time: number, duration: number) {
	const index = data.entries.findLastIndex((entry) => entry.at <= time);
	if (data.layout === "grid") {
		drawGrid(ctx, data, time, index);
	} else if (data.layout === "counter") {
		counter(ctx, data, time, index, duration);
	} else {
		chart(ctx, data, time, index, duration);
	}
}
