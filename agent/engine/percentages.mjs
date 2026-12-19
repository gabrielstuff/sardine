import { createCanvas } from "./canvas.mjs";
import { rect, circle, clamp, ease } from "../../lab/domain/drawing.mjs";

const ink = "#20172F";
const paper = "#FFF9F2";
const pink = "#ED3673";

function font(ctx, size, weight = 800) {
	ctx.font = weight + " " + size + "px Jakarta" + weight;
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
}
function text(ctx, copy, x, y, size, color, limit = 620, weight = 800) {
	font(ctx, size, weight);
	ctx.fillStyle = color;
	ctx.fillText(copy, x, y + size * 0.36, limit);
}
function lines(ctx, heading, y, size, step, boxed = false) {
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
function gradient(ctx, x, width, from, to) {
	const fill = ctx.createLinearGradient(x, 0, x + width, 0);
	fill.addColorStop(0, from);
	fill.addColorStop(1, to);
	return fill;
}
function action(ctx, label, y) {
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
	]) {
		const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
		glow.addColorStop(0, color);
		glow.addColorStop(1, color + "00");
		rect(ctx, 0, 0, 450, 800, glow);
	}
	return canvas;
}
let backdrop;

function roll(ctx, entry, previous, elapsed, duration) {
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
	function digit(char, x, y) {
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

function counter(ctx, data, time, index, duration) {
	backdrop ??= makeBackdrop();
	ctx.drawImage(
		backdrop,
		-34 + Math.sin(time * 0.49) * 18,
		-52 + Math.cos(time * 0.41) * 21,
		788,
		1400,
	);
	const end = data.endCard;
	if (end && time >= end.at) {
		ctx.save();
		const progress = ease((time - end.at) / 0.38);
		ctx.globalAlpha = progress;
		ctx.translate(0, 30 * (1 - progress));
		lines(ctx, end.heading, 530, 48, 59);
		text(ctx, end.detail, 360, 635, 28, ink, 610, 600);
		action(ctx, end.action, 712);
		text(ctx, data.brand, 360, 795, 25, ink, 525, 600);
		ctx.restore();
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
	font(ctx, 19, 600);
	const sourceWidth = Math.min(633, ctx.measureText(data.source).width + 32);
	rect(ctx, 360 - sourceWidth / 2, 950, sourceWidth, 40, "#352939DF", 8);
	text(ctx, data.source, 360, 969, 19, "#FFFFFF", sourceWidth - 20, 600);
	ctx.restore();
}

function sparkle(ctx, x, y, r, angle, fill) {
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
function graph(ctx, entries, index, time, closing) {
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
function chart(ctx, data, time, index, duration) {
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
	const coral = gradient(ctx, 47, 51, pink, "#FF7F47");
	circle(ctx, 74, 114, 25, coral);
	sparkle(ctx, 74, 114, 19, Math.sin(time * 1.2) * 0.23, "#FFFFFF");
	font(ctx, 30);
	ctx.fillStyle = ink;
	ctx.textAlign = "left";
	ctx.fillText(data.brand, 110, 125, 285);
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

export function drawPercentages(ctx, data, time, duration) {
	const index = data.entries.findLastIndex((entry) => entry.at <= time);
	if (data.layout === "counter") {
		counter(ctx, data, time, index, duration);
	} else {
		chart(ctx, data, time, index, duration);
	}
}
