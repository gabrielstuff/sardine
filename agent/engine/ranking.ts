import { elementAt } from "../../lab/domain/sequence.ts";
import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import type { Layout } from "../domain/composition.ts";
type Ranking = Layout<"ranking">;
import { rect, circle, path, ease, seededRandom, tau } from "../../lab/domain/drawing.ts";
import {
	brandMark,
	ink,
	paper,
	font,
	text,
	lines,
	gradient,
	pastel,
	pastelEndCard,
	sourceTag,
	sparkle,
} from "./portrait.ts";

const metals = [
	["#FFE569", "#FFB42D"],
	["#F7FBFF", "#ABBCDA"],
	["#FFC492", "#E27E59"],
];

function medal(ctx: Pen, x: number, y: number, rank: number) {
	const [light, dark] = metals[rank - 1];
	for (const side of [-1, 1]) {
		path(
			ctx,
			[
				[x + side * 17, y - 18],
				[x + side * 5, y - 18],
				[x - side * 4, y - 2],
				[x + side * 6, y + 3],
			],
			side < 0 ? "#326BDD" : "#9DE8FF",
		);
	}
	circle(ctx, x, y + 5, 14, dark);
	circle(ctx, x, y + 4, 11, light);
	text(ctx, String(rank), x, y + 3, 15, ink);
}

function list(ctx: Pen, data: Ranking, time: number) {
	pastel(ctx, time);
	const end = data.endCard;
	if (pastelEndCard(ctx, end, time, end?.footer ?? data.brand)) {
		return;
	}
	ctx.save();
	// Keep the winner visible even for the minimum interval before the end card.
	if (end) {
		const pause = Math.min(0.46, Math.max(0, end.at - elementAt(data.entries, -1).at - 0.6));
		ctx.globalAlpha = ease((end.at - pause - time) / 0.17);
	}
	lines(ctx, data.heading, 220, 34, 47, true);
	if (data.context) {
		text(ctx, data.context, 360, 294, 24, ink);
	}
	for (const [index, entry] of data.entries.entries()) {
		const rank = data.entries.length - index;
		const y = 346 + (rank - 1) * 73;
		rect(ctx, 198, y - 25, 86, 50, gradient(ctx, 198, 86, "#EA1674", "#FE5948"), 5);
		if (rank <= 3) {
			medal(ctx, 221, y, rank);
		}
		text(ctx, String(rank), rank <= 3 ? 259 : 241, y - 2, 33, "#FFFFFF");
		if (time < entry.at) {
			continue;
		}
		const rise = entry.at === 0 ? 1 : ease((time - entry.at) / 0.17);
		ctx.save();
		ctx.globalAlpha *= rise;
		font(ctx, 32);
		ctx.textAlign = "left";
		ctx.lineJoin = "round";
		ctx.strokeStyle = "#151219";
		ctx.lineWidth = 7;
		ctx.fillStyle = "#FFFFFF";
		const baseline = y + 10 + 22 * (1 - rise);
		ctx.strokeText(entry.label, 301, baseline, 337);
		ctx.fillText(entry.label, 301, baseline, 337);
		ctx.restore();
	}
	sourceTag(ctx, data.source, 346 + 73 * data.entries.length);
	ctx.restore();
}

function confetti(ctx: Pen, elapsed: number) {
	if (elapsed < 0 || elapsed > 1.2) {
		return;
	}
	const palette = ["#FF6A52", "#FFDB59", "#F54497", "#89F4DB", "#FFFFFF"];
	for (let i = 0; i < 64; i++) {
		const u = elapsed - seededRandom(i) * 0.12;
		if (u < 0) {
			continue;
		}
		const x = 336 + (i % 2 === 0 ? 1 : -1) * (91 + (108 + 165 * seededRandom(i + 91)) * u);
		const y = 388 - (120 + 230 * seededRandom(i + 170)) * u + 340 * u * u;
		ctx.save();
		ctx.globalAlpha = 1 - ease((y - 364) / 19);
		ctx.translate(x, y);
		ctx.rotate(i + 7 * u);
		rect(ctx, -3, -6, 6, 13, palette[i % palette.length], 1);
		ctx.restore();
	}
}

function trophy(ctx: Pen, time: number, age: number) {
	ctx.save();
	ctx.translate(336, 402 + Math.sin(time * 4) * 6);
	const scale = 1 - ease((age + 0.24) / 0.24);
	ctx.scale(scale, scale);
	ctx.rotate(0.07 * Math.sin(time * 3));
	const gold = gradient(ctx, -49, 98, "#FFF598", "#FFAA0B");
	for (const side of [-1, 1]) {
		ctx.beginPath();
		ctx.arc(side * 40, -11, 24, 0, tau);
		ctx.strokeStyle = "#FFC044";
		ctx.lineWidth = 8;
		ctx.stroke();
		sparkle(ctx, side * 92, -22 + side * 14, 11 + 4 * Math.sin(time * 4 + side), time, "#FFE693");
	}
	rect(ctx, -8, 17, 16, 30, gold);
	rect(ctx, -29, 41, 58, 10, gold, 5);
	rect(ctx, -43, -43, 86, 75, gold, [4, 4, 43, 43]);
	rect(ctx, -48, -46, 96, 10, "#FFF4A1", 5);
	sparkle(ctx, 0, -10, 23, 0, "#BA561F");
	ctx.restore();
}

function podiumStep(ctx: Pen, rank: number, entry: Ranking["entries"][number], time: number) {
	const x = [336, 158, 514][rank - 1];
	const age = time - entry.at;
	const progress = entry.at === 0 ? 1 : ease(age / 0.32);
	const lift = Math.sin(progress * Math.PI) * 9;
	const top = 546 - (4 - rank) * 37 * progress - lift;
	const [light, dark] = metals[rank - 1];
	rect(
		ctx,
		x - 85,
		top,
		170,
		238,
		age < 0 ? "#50435F" : gradient(ctx, x - 85, 170, light, dark),
		16,
	);
	rect(ctx, x - 77, top + 5, 154, 5, "#FFFFFF55", 3);
	text(ctx, String(rank), x, top + 39, 43, age < 0 ? "#E8DCF5" : ink);
	if (age < 0) {
		if (rank === 1) {
			trophy(ctx, time, age);
		}
		text(ctx, "?", x, top - 50 + Math.sin(time * 4 + rank) * 4, 47, "#D0B9DF");
		return;
	}
	ctx.save();
	ctx.globalAlpha = progress;
	ctx.translate(0, top);
	const pair = entry.label.split(" + ");
	if (pair.length === 2) {
		text(ctx, pair[0], x, -66, 32, "#FFFFFF", 158);
		text(ctx, "+ " + pair[1], x, -29, 30, "#FFFFFF", 158);
	} else {
		text(ctx, entry.label, x, -46, 32, "#FFFFFF", 158);
	}
	if (rank === 1) {
		sparkle(ctx, x - 86, -79, 15 + 4 * Math.sin(time * 6), time * 0.5, light);
		sparkle(ctx, x + 86, -62, 9 + 4 * Math.sin(time * 5), time * 0.6, light);
	}
	ctx.restore();
}

function standings(ctx: Pen, entries: Ranking["entries"], time: number) {
	ctx.save();
	ctx.beginPath();
	ctx.roundRect(44, 313, 584, 303, 32);
	ctx.clip();
	rect(ctx, 44, 313, 584, 303, gradient(ctx, 44, 584, "#241435", "#411C51"));
	for (let lane = 0; lane < 7; lane++) {
		ctx.beginPath();
		ctx.ellipse(
			469 + 34 * Math.sin(time * 0.7),
			282,
			451 + lane * 21,
			205 + lane * 20,
			-0.35,
			0,
			tau,
		);
		ctx.lineWidth = lane === 2 ? 10 : 2;
		ctx.strokeStyle = lane === 2 ? "#FF688C30" : "#FFFEFF1C";
		ctx.stroke();
	}
	for (const rank of [2, 3, 1]) {
		podiumStep(ctx, rank, entries[entries.length - rank], time);
	}
	confetti(ctx, time - elementAt(entries, -1).at);
	ctx.restore();
	const rows = entries.length - 3;
	const gap = Math.min(68, 268 / Math.max(1, rows));
	for (let rank = 4; rank <= entries.length; rank++) {
		const entry = entries[entries.length - rank];
		const y = 639 + gap * (rank - 3.5);
		const age = time - entry.at;
		const reveal = entry.at === 0 ? 1 : ease(age / 0.23);
		const active = age >= 0 && age < 0.8;
		const highlight = active ? 1 - ease((age - 0.37) / 0.43) : 0;
		rect(ctx, 50, y - gap * 0.45, 572, gap * 0.9, "#F4EBE7", 12);
		if (highlight > 0) {
			ctx.save();
			ctx.globalAlpha = highlight;
			rect(ctx, 50, y - gap * 0.45, 572 * reveal, gap * 0.9, "#FFE498", 12);
			ctx.restore();
		}
		circle(ctx, 87, y, gap * 0.34, age >= 0 ? ink : "#E2D6D7");
		text(ctx, String(rank), 87, y - 1, 24, age >= 0 ? "#FFFFFF" : ink);
		if (age < 0) {
			rect(ctx, 135, y - 4, 120, 8, "#E1D2D1", 4);
			continue;
		}
		ctx.save();
		ctx.globalAlpha = reveal;
		font(ctx, 31);
		ctx.fillStyle = ink;
		ctx.textAlign = "left";
		ctx.fillText(entry.label, 132 + 32 * (1 - reveal), y + 10, 448);
		ctx.restore();
	}
	return 660 + gap * rows;
}

function podium(ctx: Pen, data: Ranking, time: number) {
	rect(ctx, 0, 0, 720, 1280, paper);
	brandMark(ctx, data.brand, time);
	ctx.save();
	ctx.translate(540, 112);
	ctx.rotate(-0.07);
	rect(ctx, -80, -26, 160, 52, "#FFDC52", 10);
	for (let i = 0; i < 4; i++) {
		for (let j = i % 2; j < 4; j += 2) {
			rect(ctx, -64 + 7 * i, -14 + 7 * j, 7, 7, ink);
		}
	}
	text(ctx, "TOP " + data.entries.length, 19, -1, 26, ink);
	ctx.restore();
	ctx.save();
	ctx.translate(-24, 0);
	const multi = data.heading.length === 2;
	lines(ctx, data.heading, multi ? 199 : 202, multi ? 42 : 56, 47);
	if (data.context) {
		text(ctx, data.context, 360, multi ? 274 : 264, 30, "#A71851", 558, 600);
	}
	ctx.restore();
	const y = standings(ctx, data.entries, time);
	const end = data.endCard;
	if (end && time >= end.at) {
		ctx.save();
		const show = ease((time - end.at) / 0.26);
		ctx.globalAlpha = show;
		ctx.translate(0, 18 * (1 - show));
		rect(ctx, 45, y, 582, 102, gradient(ctx, 45, 582, "#BC1354", "#D44023"), 22);
		text(ctx, end.heading[0], 336, y + 25, 23, "#FFFFFF", 540, 600);
		text(ctx, end.action, 336, y + 66, 39, "#FFFFFF", 504);
		sparkle(ctx, 583, y + 47, 15 + 3 * Math.sin(time * 6), time, "#FFE592");
		ctx.restore();
	} else if (end) {
		text(ctx, end.detail, 336, y + 50, 24, ink, 567, 600);
	}
	text(ctx, data.source, 336, y + (end ? 135 : 24), 21, "#5E5062", 573, 600);
}

export function drawRanking(ctx: Pen, data: Ranking, time: number) {
	if (data.layout === "list") {
		list(ctx, data, time);
	} else {
		podium(ctx, data, time);
	}
}
