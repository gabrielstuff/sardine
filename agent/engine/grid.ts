import { elementAt } from "../../lab/domain/sequence.ts";
import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import type { Layout } from "../domain/composition.ts";
type Grid = Extract<Layout<"percentages">, { layout: "grid" }>;
import { rect, circle, ease, clamp } from "../../lab/domain/drawing.ts";
import { brandMark, gradient, ink, paper, font, text, sparkle } from "./portrait.ts";

const palette = ["#9BC9FA", "#FF809A", "#76E4CC", "#B8A0FA", "#FFA361", "#FFCB46"];

// Assign each percentage point a fixed seat. A seek never depends on earlier frames.
function seats(ctx: Pen, rows: Grid["entries"], time: number, hintIndex: number) {
	let first = 0;
	for (const [index, row] of rows.entries()) {
		for (let j = 0; j < row.value; j++) {
			const seat = first + j;
			const x = 83 + 26 * (seat % 10);
			const y = 341 + Math.floor(seat / 10) * 25;
			const age = time - row.at;
			const progress =
				hintIndex === index
					? ease((rows[0].at - time) / 0.22)
					: row.at === 0
						? 1
						: ease((age - (j / row.value) * 0.48) / 0.25);
			const wave = hintIndex === index ? 0.09 * Math.sin(time * 5 - seat * 0.25) : 0;
			const scale = 0.75 + 0.25 * progress + 0.21 * Math.sin(progress * Math.PI) + wave;
			const color = progress === 0 ? "#524765" : palette[index];
			ctx.save();
			ctx.translate(x, y);
			ctx.scale(scale, scale);
			circle(ctx, 0, -6, 4.6, color);
			rect(ctx, -8, 0, 16, 10, color, [6, 6, 2, 2]);
			ctx.restore();
		}
		first += row.value;
	}
}

function feature(ctx: Pen, data: Grid, active: number, time: number) {
	const rows = data.entries;
	const hint = active < 0;
	const largest = rows.reduce((a, b) => (a.value >= b.value ? a : b));
	const row =
		hint && data.question ? { ...data.question, at: 0, value: largest.value } : rows[active];
	const hintIndex = hint ? rows.indexOf(largest) : -1;
	const accent = palette[hint ? hintIndex : active];
	rect(ctx, 44, 302, 586, 337, gradient(ctx, 44, 586, "#22152E", "#39204A"), 32);
	seats(ctx, rows, time, hintIndex);
	const elapsed = time - row.at;
	const pop = Math.sin(Math.PI * clamp(elapsed / 0.43));
	const x = 477;
	const parts = row.label.split(" + ");
	if (parts.length === 2) {
		text(ctx, parts[0], x, 364, 31, "#FFFFFF", 219);
		text(ctx, "+ " + parts[1], x, 400, 31, "#FFFFFF", 219);
	} else {
		text(ctx, row.label, x, 384, 32, "#FFFFFF", 232);
	}
	text(ctx, row.value + " %", x, 480, 74 + pop * 6, accent, 242);
	sparkle(ctx, 587, 341, 14 + 4 * Math.sin(time * 5), time * 0.65, accent);
	sparkle(ctx, 377, 530, 10 + pop * 5, -time, accent);
	if (row.detail) {
		text(ctx, row.detail, 336, 609, 21, "#FFFCFA", 548, 600);
	}
}

function legend(ctx: Pen, rows: Grid["entries"], active: number, time: number) {
	// Keep all labels available as choices. Sort by share only after the last reveal.
	const change = time - elementAt(rows, -1).at;
	const order =
		change < 0.88
			? rows.toSorted((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0))
			: rows.toSorted((a, b) => b.value - a.value);
	const height = 286 / order.length;
	for (const [rank, row] of order.entries()) {
		const y = 653 + height * (rank + 0.5);
		const index = rows.indexOf(row);
		const color = palette[index];
		const known = index <= active;
		const current = index === active;
		const slide = !known || row.at === 0 ? 1 : ease((time - row.at) / 0.28);
		ctx.save();
		ctx.globalAlpha = ease(Math.abs(change - 0.88) / 0.17);
		ctx.translate(9 * (1 - slide), 0);
		if (current || !known) {
			rect(ctx, 44, y - 22, 586, 44, current ? color : "#F3E9E5", 12);
		}
		rect(ctx, 61, y - 12, 24, 24, current ? ink : known ? color : "#D9CBD0", 6);
		font(ctx, 26);
		ctx.fillStyle = ink;
		ctx.textAlign = "left";
		ctx.fillText(row.label, 101, y + 9, 385);
		ctx.textAlign = "right";
		ctx.fillText(known ? row.value + " %" : "?", 608, y + 9, 102);
		ctx.restore();
	}
}

export function drawGrid(ctx: Pen, data: Grid, time: number, active: number) {
	rect(ctx, 0, 0, 720, 1280, paper);
	brandMark(ctx, data.brand, time);
	rect(ctx, 422, 92, 205, 47, "#FFE184", 23);
	text(ctx, data.metric, 524, 114, 23, ink, 180);
	text(ctx, data.heading[0], 337, 200, 54, ink, 580);
	if (data.context) {
		text(ctx, data.context, 337, 261, 29, "#A71851", 571, 600);
	}
	feature(ctx, data, active, time);
	legend(ctx, data.entries, active, time);
	const end = data.endCard;
	if (end && time >= end.at) {
		ctx.save();
		const show = ease((time - end.at) / 0.32);
		ctx.globalAlpha = show;
		ctx.translate(0, 20 * (1 - show));
		rect(ctx, 44, 954, 586, 71, gradient(ctx, 44, 586, "#B31455", "#CB381F"), 18);
		text(ctx, end.heading[0], 337, 972, 19, "#FFFFFF", 541, 600);
		text(ctx, end.action, 337, 1004, 30, "#FFFFFF", 509);
		ctx.restore();
	} else if (end) {
		text(ctx, end.detail, 336, 989, 22, ink, 568, 600);
	}
	text(ctx, data.source, 336, 1057, 19, "#63566B", 571, 600);
}
