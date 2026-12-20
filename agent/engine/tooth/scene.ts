import type { Canvas } from "@napi-rs/canvas";
import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import type { Layout } from "../../domain/composition.ts";
type Tooth = Layout<"tooth">;
type Targets = Partial<Record<string, Array<number>>>;
import { createCanvas } from "../canvas.ts";
import { font, sparkle, text } from "../portrait.ts";
import { circle, rect, path, ease, seededRandom as noise } from "../../../lab/domain/drawing.ts";
import { pose } from "./motion.ts";
import { crown, root, front, forceps, band, paint } from "./art.ts";
import { cleaners, resorbingCells, wound } from "./cells.ts";
import { section, ligament, follicle } from "./tissue.ts";

function mouth(ctx: Pen) {
	rect(ctx, -500, -1200, 1000, 1900, band(ctx, -431, 530, "#410B22", "#800F2C", "#CE3552"));
	paint(ctx, "M-460 -343 Q-170 -411 5 -313 Q207 -424 465 -326 V420 H-460Z", "#781029");
	paint(ctx, "M-450 -230 Q-255 -355 5 -228 Q280 -325 455 -207 V500 H-450Z", "#A31F39");
	paint(ctx, "M-452 -172 Q1 -305 456 -166 V459 H-452Z", "#BF2A43");
}
function primary(ctx: Pen, s: ReturnType<typeof pose>) {
	if (s.pull >= 1) {
		return;
	}
	const x = s.pull * (s.free ? 510 : 92);
	const y = s.free ? -230 * Math.sin(Math.PI * s.pull) - 131 * s.pull : -s.pull * 628;
	if (s.pull > 0 && s.pull < 0.32) {
		for (let i = 0; i < 8; i++) {
			const offset = 11 * i - 39;
			const strength = 1 - ease((s.pull - 0.02 - noise(i) * 0.07) / 0.08);
			if (strength > 0) {
				path(
					ctx,
					[
						[offset, -7],
						[x + offset, y + 5],
					],
					"#FFDAA9",
					strength * 3,
				);
			}
		}
	}
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(s.turn + (s.free ? s.pull * 2.7 : 0));
	root(ctx, s.root, 50, s.resorbed > 0.005);
	crown(ctx);
	if (s.tool > 0) {
		ctx.translate(0, -750 * (1 - s.tool));
		forceps(ctx, s.opening);
	}
	ctx.restore();
}

function jaw(
	ctx: Pen,
	s: ReturnType<typeof pose>,
	time: number,
	cut: boolean,
	stage: Tooth["stage"],
) {
	const targets: Targets = {
		crown: [0, -98],
		root: [0, s.root],
		successor: [0, s.adultTop + 51],
		gum: [0, -10],
	};
	if (cut) {
		section(ctx, time, s.eruption);
	} else {
		mouth(ctx);
	}
	for (const side of [-1, 1]) {
		ctx.save();
		ctx.translate(228 * side, side * 3);
		ctx.rotate(side * 0.029);
		if (cut) {
			ligament(ctx, 0, 295, 54);
		}
		root(ctx, 310, 52);
		crown(ctx);
		ctx.restore();
	}
	if (cut) {
		if (s.pull > 0 && s.healed < 1) {
			Object.assign(targets, wound(ctx, s.clot, s.healed, time));
			if (stage === "healing" && s.healed < 1) {
				ctx.save();
				ctx.globalAlpha = ease(time / 0.3) * (1 - ease((s.healed - 0.6) / 0.33));
				const moving = cleaners(ctx, time, s.healed);
				if (s.healed < 0.87 && time > 0.12) {
					targets.macrophage = moving;
				}
				ctx.restore();
			}
		}
		if (!s.pull) {
			ligament(ctx, 0, s.root, 50);
		}
		const neck = s.adultTop + 230;
		const length = 159 + 137 * s.resorbed + 82 * s.eruption;
		const bottom = neck + length;
		ctx.save();
		ctx.globalAlpha = 1 - ease((s.eruption - 0.41) / 0.26);
		follicle(ctx, s.adultTop, bottom);
		ctx.restore();
		ctx.save();
		ctx.translate(0, neck);
		root(ctx, length, 61);
		crown(ctx, true);
		ctx.restore();
	} else if (s.eruption > 0) {
		ctx.save();
		ctx.translate(0, s.adultTop + 230);
		crown(ctx, true);
		ctx.restore();
	}
	primary(ctx, s);
	if (cut && stage === "resorption") {
		ctx.save();
		ctx.globalAlpha = ease(time / 0.28) * (1 - ease((s.resorbed - 0.81) / 0.19));
		resorbingCells(ctx, s.root, s.resorbed, time);
		ctx.restore();
	}
	if (!cut) {
		front(ctx, s.pull > 0.05 && s.eruption === 0, s.drop);
	}
	return targets;
}

function view(
	ctx: Pen,
	s: ReturnType<typeof pose>,
	stage: Tooth["stage"],
	time: number,
	pixel: boolean,
) {
	ctx.save();
	ctx.translate(360, 640);
	ctx.scale(s.zoom, s.zoom);
	ctx.translate(0, -s.focus);
	const targets = jaw(ctx, s, time, s.section > 0, stage);
	ctx.restore();
	if (s.section > 0 && s.section < 1) {
		const height = s.section * 640;
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, 0, 720, 640 - height);
		ctx.rect(0, 640 + height, 720, 640 - height);
		ctx.clip();
		ctx.translate(360, 640);
		ctx.scale(s.zoom, s.zoom);
		ctx.translate(0, -s.focus);
		jaw(ctx, s, time, false, stage);
		ctx.restore();
		for (const y of [640 - height, 640 + height]) {
			rect(ctx, 0, y - 6, 720, 12, "#71FEE557");
			rect(ctx, 0, y - 2, 720, 4, "#D3FFF5");
		}
	}
	if (stage === "rewind") {
		for (let i = 0; i < 1280; i += 9) {
			rect(ctx, 0, i + (Math.floor(time * 24) % 9), 720, 4, "#D7ECFF39");
		}
	}
	if (stage === "smile" && s.section === 0) {
		for (const [x, y, a] of [
			[-70, -181, 0.3],
			[63, -128, 1.3],
			[-202, -118, 2.1],
		]) {
			const pulse = Math.max(0, Math.sin(time * 4 - a * 3));
			if (pulse > 0) {
				sparkle(
					ctx,
					360 + x * s.zoom,
					640 + (y - s.focus) * s.zoom,
					4 + 31 * pulse,
					a * 0.2,
					"#FFFFFF",
				);
			}
		}
	}
	if (!pixel) {
		const shade = band(ctx, 1001, 280, "#0E122500", "#0E1225A6", "#0E1225FF");
		rect(ctx, 0, 1001, 720, 280, shade);
	}
	return targets;
}

function labels(ctx: Pen, data: Tooth, time: number, s: ReturnType<typeof pose>, targets: Targets) {
	const cue = data.cues?.findLast((item) => item.at <= time);
	if (!cue) {
		return;
	}
	const pixel = data.style === "pixel";
	const tint = "#74F7CD";
	const [tx, ty] = (cue.target ? targets[cue.target] : undefined) ?? [0, 0];
	const x = 360 + tx * s.zoom,
		y = 640 + (ty - s.focus) * s.zoom;
	ctx.save();
	ctx.globalAlpha = cue.at === 0 ? 1 : ease((time - cue.at) / 0.17);
	if (!pixel) {
		rect(ctx, 0, 0, 720, 319, band(ctx, 0, 319, "#101426FB", "#101426EA", "#10142600"));
		if (cue.tag) {
			font(ctx, 21);
			const width = Math.min(492, ctx.measureText(cue.tag).width + 44);
			rect(ctx, 340 - width / 2, 80, width, 39, tint, 19);
			text(ctx, cue.tag, 340, 99, 21, "#142038", width - 22);
		}
		for (const [i, line] of cue.heading.entries()) {
			text(ctx, line, 340, 162 + i * 51, 43, "#FFF9E5", 590);
		}
	} else {
		ctx.font = "bold 23px DejaVu Sans Mono";
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.lineJoin = "round";
		ctx.strokeStyle = "#0B0B14";
		ctx.lineWidth = 7;
		ctx.fillStyle = "#FFFFFF";
		if (cue.tag) {
			ctx.strokeText(cue.tag, 47, 105, 549);
			ctx.fillText(cue.tag, 47, 105, 549);
		}
	}
	if (cue.target && targets[cue.target] && x > 30 && x < 654 && y > 290 && y < 1100) {
		const left = x > 355 ? 109 : 593;
		const labelY = pixel ? 262 : 255;
		const points = [
			[left, labelY + 16],
			[left, labelY + 45],
			[x, y],
		];
		path(ctx, points, "#111025AD", 6);
		path(ctx, points, pixel ? "#FFF9EF" : tint, 2.5);
		circle(ctx, x, y, 8, "#1E1330");
		circle(ctx, x, y, 5, tint);
	}
	if (pixel) {
		ctx.lineWidth = 7;
		ctx.strokeStyle = "#141022";
		ctx.fillStyle = "#FFFFFF";
		const start = x > 355 ? 50 : 608;
		ctx.textAlign = x > 355 ? "left" : "right";
		for (const [i, line] of cue.heading.entries()) {
			const y = 254 + i * 28;
			ctx.strokeText(line, start, y, 455);
			ctx.fillText(line, start, y, 455);
		}
	}
	ctx.restore();
}

let cachedPixels: Canvas | undefined;
export function drawTooth(ctx: Pen, data: Tooth, time: number, duration: number) {
	const pixel = data.style === "pixel";
	const s = pose(data.stage, pixel, time, duration);
	const pixels = pixel ? (cachedPixels ??= createCanvas(270, 480)) : undefined;
	const surface = pixels?.getContext("2d") ?? ctx;
	surface.save();
	if (pixel) {
		surface.scale(270 / 720, 270 / 720);
	}
	surface.lineJoin = "round";
	surface.lineCap = "round";
	rect(
		surface,
		0,
		0,
		720,
		1280,
		pixel ? "#11121B" : band(surface, 0, 960, "#0E1328", "#172341", "#2A2542"),
	);
	const targets = view(surface, s, data.stage, time, pixel);
	surface.restore();
	if (pixels) {
		ctx.imageSmoothingEnabled = false;
		ctx.drawImage(pixels, 0, 0, 720, 1280);
	}
	labels(ctx, data, time, s, targets);
}
