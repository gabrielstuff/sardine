import { elementAt } from "../../lab/domain/sequence.ts";
import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import type { Layout } from "../domain/composition.ts";
type Tiers = Layout<"tiers">;
import { circle, rect, path, ease } from "../../lab/domain/drawing.ts";
import { font, text, gradient } from "./portrait.ts";

const dark = "#181519",
	white = "#FFFEFF";
const boardHeight = 394;
const colors = ["#F28685", "#F6BD83", "#F9DE8B", "#CBFC90"];
function sunset(ctx: Pen, x: number, width: number) {
	return gradient(ctx, x, width, "#E0419B", "#F07B4B");
}
function stack(
	ctx: Pen,
	copy: Array<string>,
	x: number,
	y: number,
	size: number,
	step: number,
	width: number,
	fill = white,
) {
	for (const [i, line] of copy.entries()) {
		text(ctx, line, x, y + step * (i - (copy.length - 1) / 2), size, fill, width);
	}
}

function board(ctx: Pen, data: Tiers) {
	rect(ctx, 0, 0, 720, 1280, dark);
	font(ctx, 32);
	ctx.textAlign = "left";
	ctx.fillStyle = white;
	ctx.fillText(data.title, 74, 194, 365);
	rect(ctx, 466, 164, 181, 36, sunset(ctx, 466, 181), 7);
	text(ctx, data.tag, 556, 181, 18, white, 164);
	for (const [index, line] of data.heading.entries()) {
		font(ctx, 18);
		ctx.textAlign = "left";
		ctx.fillStyle = index ? "#FFE2AF" : white;
		ctx.fillText(line, 74, 226 + index * 22, 570);
	}
	const height = boardHeight / data.rows.length;
	for (const [i, row] of data.rows.entries()) {
		const y = 272 + i * height;
		rect(ctx, 74, y, 573, height - 3, "#242124");
		rect(ctx, 74, y, 121, height - 3, colors[i]);
		stack(ctx, row.heading, 134, y + height / 2 - (row.detail ? 11 : 2), 20, 22, 108, dark);
		if (row.detail) {
			text(
				ctx,
				row.detail,
				134,
				y + height / 2 + (row.heading.length === 2 ? 24 : 12),
				13,
				dark,
				110,
			);
		}
	}
	text(ctx, data.source, 360, 907, 14, "#C5BAC5", 575, 600);
}

function card(
	ctx: Pen,
	entry: Tiers["entries"][number],
	scale: number,
	badge: string | null,
	shine: number,
) {
	ctx.save();
	ctx.scale(scale, scale);
	if (shine > 0) {
		ctx.shadowColor = "#FFCF80";
		ctx.shadowBlur = 22 * shine;
	}
	rect(ctx, -46, -42, 92, 84, white, 7);
	ctx.shadowBlur = 0;
	const split = entry.label.indexOf(" ");
	const lines =
		split < 0 ? [entry.label] : [entry.label.slice(0, split), entry.label.slice(split + 1)];
	stack(ctx, lines, 0, -12, 17, 19, 82, "#221F2C");
	if (badge) {
		rect(ctx, -22, 11, 44, 20, sunset(ctx, -22, 44), 10);
		text(ctx, badge, 0, 20, 13, white, 39);
	}
	ctx.restore();
}

function pointer(ctx: Pen, opacity: number) {
	ctx.save();
	ctx.translate(16, 3);
	ctx.globalAlpha = opacity;
	const shape = [
		[0, 0],
		[1, 30],
		[8, 23],
		[14, 36],
		[21, 33],
		[15, 20],
		[25, 20],
		[0, 0],
	];
	ctx.lineJoin = "round";
	path(ctx, shape, dark, 4);
	path(ctx, shape, white);
	ctx.restore();
}

function match(ctx: Pen, data: Tiers, time: number, ordered: Tiers["entries"]) {
	const { entries, rows, roundStarts } = data;
	const deckStart = 360 - (entries.length - 1) * 32;
	rect(ctx, 74, 682, 573, 211, "#29262A");
	const first = roundStarts[0];
	if (time < first) {
		ctx.save();
		ctx.globalAlpha = ease((first - time) / 0.42);
		stack(ctx, data.question, 360, 802, 41, 46, 543);
		ctx.restore();
	}
	for (const [index, start] of roundStarts.entries()) {
		const firstDrop = ordered[2 * index].at;
		if (time < start || time >= firstDrop - 1) {
			continue;
		}
		ctx.save();
		ctx.globalAlpha = ease((time - start) / 0.35) * ease((firstDrop - 1 - time) / 0.22);
		const r = 26 + 1.6 * Math.sin(time * 6);
		ctx.shadowBlur = 23;
		ctx.shadowColor = "#ED43729A";
		circle(ctx, 360, 816, r, sunset(ctx, 332, 56));
		ctx.shadowBlur = 0;
		text(ctx, "VS", 360, 815, 21, white);
		ctx.restore();
	}
	// Draw cards in transit above the deck and the completed rows.
	const layer = (index: number) =>
		time < roundStarts[Math.floor(index / 2)] ? 0 : time >= ordered[index].at ? 1 : 2;
	for (const [index, entry] of [...ordered.entries()].sort(([a], [b]) => layer(a) - layer(b))) {
		const start = roundStarts[Math.floor(index / 2)];
		const enter = ease((time - start) / 0.52);
		const drop = ease(1 + (time - entry.at) / 0.94);
		const deckX = deckStart + 64 * entries.indexOf(entry);
		const side = index % 2 === 0 ? -1 : 1;
		const stageX = 360 + side * 102;
		const peers = ordered
			.filter((item) => item.tier === entry.tier)
			.sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
		const boardX = 248 + peers.indexOf(entry) * 99;
		const boardY = 270 + ((entry.tier - 0.5) * boardHeight) / rows.length;
		const x = deckX + (stageX - deckX) * enter + (boardX - stageX) * drop;
		const y = 716 + 91 * enter + (boardY - 807) * drop;
		const arc = Math.sin(drop * Math.PI);
		const placed = time >= entry.at;
		const badge =
			entry.value === undefined ? rows[entry.tier - 1].heading.join(" ") : entry.value + " %";
		const pop = 1 - ease((time - entry.at) / 0.37);
		ctx.save();
		ctx.translate(x + side * arc * 11, y - 15 * Math.sin(enter * Math.PI));
		ctx.rotate(side * arc * 0.09);
		card(
			ctx,
			entry,
			0.61 + 0.39 * enter + 0.07 * arc + (placed ? 0.1 * Math.sin(pop * Math.PI) : 0),
			placed ? badge : null,
			placed && entry.tier === 1 ? 0.7 + 0.22 * Math.sin(time * 6) : 0,
		);
		const cursor = ease((time - entry.at + 1.14) / 0.18) * ease((entry.at + 0.19 - time) / 0.19);
		if (cursor > 0) {
			pointer(ctx, cursor);
		}
		ctx.restore();
	}
}

function result(ctx: Pen, data: Tiers, time: number, last: Tiers["entries"][number]) {
	const show = ease((time - data.result.at) / 0.3);
	ctx.save();
	ctx.globalAlpha = show;
	ctx.translate(0, 18 * (1 - show));
	text(ctx, data.result.heading, 360, 711, 21, white, 550);
	font(ctx, 34);
	const w = Math.min(551, ctx.measureText(last.label).width + 61);
	rect(ctx, 360 - w / 2, 732, w, 59, sunset(ctx, 360 - w / 2, w), 30);
	text(ctx, last.label, 360, 759, 34, white, w - 40);
	text(ctx, last.value + " % " + data.result.unit, 360, 812, 21, white, 544);
	ctx.restore();
}

function closing(ctx: Pen, end: NonNullable<Tiers["endCard"]>, elapsed: number) {
	const fill = ctx.createLinearGradient(176, 0, 565, 1280);
	fill.addColorStop(0, "#DB449F");
	fill.addColorStop(0.48, "#F15C72");
	fill.addColorStop(1, "#EF903F");
	rect(ctx, 0, 0, 720, 1280, fill);
	for (const [x, y] of [
		[74, 253],
		[654, 1160],
	]) {
		const r = 269 + 30 * Math.sin(elapsed * 1.7);
		const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
		glow.addColorStop(0, "#FFF9D832");
		glow.addColorStop(1, "#FFF9D800");
		rect(ctx, 0, 0, 720, 1280, glow);
	}
	ctx.save();
	ctx.globalAlpha = ease(elapsed / 0.32);
	stack(ctx, end.heading, 360, 514, 45, 48, 605);
	ctx.globalAlpha = ease((elapsed - 0.24) / 0.28);
	text(ctx, end.detail, 360, 622, 24, white, 588, 600);
	const show = ease((elapsed - 0.62) / 0.42);
	ctx.globalAlpha = show;
	const y = 678 + 24 * (1 - show);
	font(ctx, 40);
	const w = Math.min(588, ctx.measureText(end.action).width + 63);
	ctx.shadowBlur = 20;
	ctx.shadowOffsetY = 10;
	ctx.shadowColor = "#36132A55";
	rect(ctx, 360 - w / 2, y - 36, w, 72, "#232035", 36);
	ctx.shadowColor = "#00000000";
	text(ctx, end.action, 360, y - 2, 40, white, w - 48);
	if (end.footer) {
		ctx.globalAlpha = ease((elapsed - 1.08) / 0.31);
		text(ctx, end.footer, 360, 752, 21, white, 522, 600);
	}
	ctx.restore();
}

export function drawTiers(ctx: Pen, data: Tiers, time: number) {
	if (data.endCard && time >= data.endCard.at) {
		closing(ctx, data.endCard, time - data.endCard.at);
		return;
	}
	board(ctx, data);
	const ordered = data.entries.toSorted((a, b) => a.at - b.at);
	match(ctx, data, time, ordered);
	if (time >= data.result.at) {
		rect(ctx, 74, 682, 573, 211, dark);
		result(ctx, data, time, elementAt(ordered, -1));
	}
}
