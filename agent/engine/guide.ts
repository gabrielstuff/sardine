import { elementAt } from "../../lab/domain/sequence.ts";
import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import type { Layout } from "../domain/composition.ts";
type Guide = Layout<"guide">;
import { rect, circle, path, ease } from "../../lab/domain/drawing.ts";
import { font, text, sparkle } from "./portrait.ts";
import { drawGuideIcon } from "./guide-icon.ts";

const ink = "#19152B",
	violet = "#5D48C8",
	sun = "#FFDC63",
	paper = "#FCF9F1";
const accents = ["#205488", "#387256", violet];
const tints = ["#EBF4FC", "#EAF6EC", "#F0EDFF"];

function left(
	ctx: Pen,
	copy: string,
	x: number,
	y: number,
	size: number,
	color: string,
	limit: number,
	weight = 800,
) {
	font(ctx, size, weight);
	ctx.fillStyle = color;
	ctx.textAlign = "left";
	ctx.fillText(copy, x, y + size * 0.36, limit);
}

function headline(ctx: Pen, page: Guide, y: number, focus: boolean, t: number) {
	const { heading, marker } = page;
	const step = heading.length === 3 ? 62 : focus ? 91 : 77;
	for (const [i, line] of heading.entries()) {
		const last = i === heading.length - 1;
		const row = y + (i - (heading.length - 1) / 2) * step;
		const from = marker ? line.indexOf(marker) : -1;
		const type = last && heading.length > 1 ? "italic" : "normal";
		ctx.save();
		ctx.font = step + "px Display" + type;
		ctx.textAlign = "left";
		ctx.textBaseline = "alphabetic";
		const w = ctx.measureText(line).width;
		const scale = Math.min(1, 604 / w);
		ctx.translate(353, row + step * scale * 0.32 + (1 - ease((t - i * 0.045) / 0.32)) * 13);
		ctx.scale(scale, scale);
		if (marker && from >= 0) {
			const x = -w / 2 + ctx.measureText(line.slice(0, from)).width;
			const end = ctx.measureText(marker).width;
			const width = (end + 11) * ease((t - 0.18) / 0.56);
			if (width > 0) {
				ctx.save();
				ctx.translate(x - 5, -step * 0.21);
				ctx.rotate(-0.03);
				path(
					ctx,
					[
						[0, 1],
						[width, -2],
						[width - 3, step * 0.26],
						[-4, step * 0.28],
					],
					focus ? "#9778FD" : sun,
				);
				ctx.restore();
			}
		}
		ctx.fillStyle = last && heading.length > 1 ? (focus ? sun : violet) : focus ? paper : ink;
		ctx.fillText(line, -w / 2, 0);
		ctx.restore();
	}
}

function label(
	ctx: Pen,
	copy: string,
	x: number,
	y: number,
	size: number,
	fill: string,
	color: string,
	limit: number,
) {
	font(ctx, size);
	const width = Math.min(limit, ctx.measureText(copy).width + 29);
	rect(ctx, x - width / 2, y - size * 0.93, width, size * 1.86, fill, 7);
	text(ctx, copy, x, y - 1, size, color, width - 24);
}

function sheet(ctx: Pen, x: number, y: number, w: number, h: number, fill: string, border: string) {
	ctx.save();
	ctx.shadowColor = "#251B3820";
	ctx.shadowOffsetY = 10;
	ctx.shadowBlur = 23;
	rect(ctx, x, y, w, h, fill, 19);
	ctx.restore();
	rect(ctx, x, y, w, h, border, 19);
	rect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, fill, 18);
}

function notes(ctx: Pen, page: Extract<Guide, { layout: "notes" }>, t: number) {
	const { entries, stamp } = page;
	const count = entries.length;
	const height = count === 2 ? 385 : 427;
	const row = (height - 52) / count;
	ctx.save();
	ctx.translate(
		350,
		625 + (count === 2 ? 3 : 0) + Math.cos(t * 1.6) * 4 + (1 - ease(t / 0.45)) * 33,
	);
	ctx.rotate(-0.014 + 0.009 * Math.sin(t * 0.85));
	ctx.save();
	ctx.rotate(0.052);
	sheet(ctx, -308, -height / 2 + 14, 614, height + 8, "#F1EBDD", "#DDD5C4");
	ctx.restore();
	sheet(ctx, -310, -height / 2, 620, height, "#FFFFFF", "#E0DACC");
	const active = entries.findLastIndex((item) => item.at <= t);
	for (const [i, item] of entries.entries()) {
		if (t < item.at) {
			continue;
		}
		const p = item.at === 0 ? 1 : ease((t - item.at) / 0.38);
		const accent = count === 2 && i === 1 ? 2 : i;
		const color = accents[accent];
		const y = -height / 2 + 25 + i * row + row / 2;
		ctx.save();
		ctx.translate(-290 + (1 - p) * 25, y);
		ctx.globalAlpha = p;
		rect(ctx, 0, -row / 2 + 6, 580, row - 12, active === i ? color + "BB" : "#EDECF0", 13);
		rect(ctx, 2, -row / 2 + 8, 576, row - 16, tints[accent], 12);
		rect(ctx, 17, -24, 49, 49, color, 12);
		text(ctx, item.label, 42, 0, 23, "#FFFFFF", 39);
		const multi = item.details.length === 2;
		left(ctx, item.title, 83, multi ? -31 : -18, 26, ink, 472);
		for (const [index, line] of item.details.entries()) {
			left(ctx, line, 83, (multi ? 6 : 20) + index * 28, 21, "#48445B", 472, 600);
		}
		ctx.restore();
	}
	if (stamp) {
		const progress = ease((t - elementAt(entries, -1).at - 0.25) / 0.28);
		if (progress > 0) {
			ctx.save();
			ctx.globalAlpha = progress;
			ctx.translate(190, height / 2 - 2);
			ctx.rotate(-0.09);
			ctx.scale(1.48 - 0.48 * progress, 1.48 - 0.48 * progress);
			font(ctx, 20);
			const w = Math.min(214, ctx.measureText(stamp).width + 34);
			rect(ctx, -w / 2, -22, w, 44, "#B63622", 7);
			rect(ctx, -w / 2 + 3, -19, w - 6, 38, "#FFF9F2", 4);
			text(ctx, stamp, 0, -1, 20, "#B63622", w - 22);
			ctx.restore();
		}
	}
	ctx.restore();
}

function columns(ctx: Pen, page: Extract<Guide, { layout: "columns" }>, t: number) {
	for (const [i, item] of page.entries.entries()) {
		if (t < item.at) {
			continue;
		}
		const p = item.at === 0 ? 1 : ease((t - item.at) / 0.42);
		const color = i ? violet : accents[0];
		ctx.save();
		ctx.translate(194 + i * 314, 625 + Math.sin(t * 1.3 + i) * 4 + 35 * (1 - p));
		ctx.rotate((i ? 1 : -1) * (0.012 + 0.04 * (1 - p)));
		ctx.globalAlpha = p;
		sheet(ctx, -151, -179, 302, 358, i ? "#F7F5FF" : "#FFFFFF", i ? "#8D7CED" : "#D7D2C7");
		label(ctx, item.label, 0, -124, 18, color, "#FFFFFF", 268);
		ctx.font = "37px Displaynormal";
		ctx.fillStyle = ink;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(item.title, 0, -60, 267);
		rect(ctx, -127, -13, 254, 1.4, color + "3A");
		for (const [j, line] of item.details.entries()) {
			const y = 30 + j * 51;
			const live = ease((t - item.at - 0.21 - 0.24 * j) / 0.32);
			ctx.globalAlpha = p * (0.4 + 0.6 * live);
			circle(ctx, -119, y, 6, color);
			left(ctx, line, -102, y, 21, ink, 233, 600);
		}
		ctx.restore();
	}
}

function caption(ctx: Pen, items: Guide["captions"], t: number) {
	const cue = items?.findLast((item) => t >= item.at);
	if (!cue) {
		return;
	}
	const size = 31;
	const h = cue.lines.length * 41 + 40;
	font(ctx, size);
	const widths = cue.lines.map((line) => ctx.measureText(line).width);
	const w = Math.min(588, Math.max(...widths) + 52);
	ctx.save();
	ctx.translate(340, 1056 + 9 * (1 - ease((t - cue.at) / 0.2)));
	ctx.save();
	ctx.shadowColor = "#10082F3A";
	ctx.shadowBlur = 19;
	ctx.shadowOffsetY = 8;
	rect(ctx, -w / 2, -h / 2, w, h, "#171424", 17);
	ctx.restore();
	for (const [i, line] of cue.lines.entries()) {
		const y = (i - (cue.lines.length - 1) / 2) * 41;
		const scale = Math.min(1, (w - 43) / widths[i]);
		ctx.save();
		ctx.translate(0, y);
		ctx.scale(scale, scale);
		ctx.textAlign = "left";
		ctx.fillStyle = "#FFFFFF";
		const x = -widths[i] / 2;
		ctx.fillText(line, x, 10);
		if (cue.marker && line.includes(cue.marker)) {
			const start = ctx.measureText(line.slice(0, line.indexOf(cue.marker))).width;
			ctx.fillStyle = sun;
			ctx.fillText(cue.marker, x + start, 10);
		}
		ctx.restore();
	}
	ctx.restore();
}

export function drawGuide(ctx: Pen, page: Guide, t: number, seconds: number) {
	const focus = page.layout === "focus";
	const accent = focus ? sun : violet;
	rect(ctx, 0, 0, 720, 1280, focus ? "#4834B4" : paper);
	for (let i = 0; i < 21; i++) {
		const color = focus ? "#E2DCFF14" : "#6256370E";
		rect(ctx, i * 66 + 30, 0, 1.2, 1280, color);
		rect(ctx, 0, i * 66 + 18, 720, 1.2, color);
	}
	ctx.save();
	ctx.translate(57, 82);
	ctx.rotate(t * 0.46);
	sparkle(ctx, 0, 0, 15, 0, accent);
	ctx.restore();
	left(ctx, page.series, 83, 82, 18, focus ? paper : violet, 447);
	text(ctx, page.folio, 598, 82, 18, focus ? paper : ink, 125);
	rect(ctx, 44, 114, 612, 3, focus ? "#FFFFFF42" : "#DED8CA");
	rect(ctx, 44, 114, 612 * (t / seconds), 3, accent);
	const tall = page.heading.length === 3;
	label(
		ctx,
		page.kicker,
		353,
		tall ? 172 : 190,
		18,
		focus ? "#342589" : "#E5EEFA",
		focus ? paper : "#1D4165",
		605,
	);
	headline(ctx, page, tall ? 302 : focus ? 311 : 309, focus, t);
	if (focus) {
		drawGuideIcon(ctx, page.icon, t);
	} else if (page.layout === "columns") {
		columns(ctx, page, t);
	} else {
		notes(ctx, page, t);
	}
	if (page.tip) {
		const enter = focus ? 0.24 : elementAt(page.entries, -1).at + 0.29;
		const progress = ease((t - enter) / 0.32);
		ctx.save();
		ctx.globalAlpha = progress;
		ctx.translate(0, 12 * (1 - progress));
		label(ctx, page.tip, 347, 886, focus ? 27 : 23, sun, ink, 600);
		ctx.restore();
	}
	if (page.source) {
		text(ctx, page.source, 347, 945, 17, focus ? "#F1EDFF" : "#655F72", 575, 600);
	}
	caption(ctx, page.captions, t);
}
