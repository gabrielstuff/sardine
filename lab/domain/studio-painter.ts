import { context2D, paintImage } from "./surface.ts";
import type { Pen, Surface, Picture, CanvasFactory } from "./surface.ts";
import type { StudioPage } from "./studio.ts";
import { coast } from "./coast.ts";
import { rect, circle, ease, seededRandom as random, tau } from "./drawing.ts";
import { makeRotaryPlate } from "./rotary-plate.ts";
import { coastPalette, photoSlots, rotaryCaptionFraction } from "./studio.ts";
const paper = "#fbf4df",
	ink = "#0d222b";
function label(
	ctx: Pen,
	s: string,
	x: number,
	y: number,
	size: number,
	color: string,
	align: CanvasTextAlign = "left",
	font = "Jakarta800",
	width = Infinity,
) {
	ctx.textAlign = align;
	ctx.textBaseline = "middle";
	ctx.fillStyle = color;
	ctx.font = size + "px " + font + ", sans-serif";
	if (Number.isFinite(width)) {
		ctx.fillText(s, x, y, width);
	} else {
		ctx.fillText(s, x, y);
	}
}
function heading(
	ctx: Pen,
	text: string,
	x: number,
	y: number,
	w: number,
	maxHeight: number,
	size: number,
	color: string,
	font: string,
	center = false,
) {
	if (!text) {
		return;
	}
	let lines;
	for (;;) {
		ctx.font = size + "px " + font + ", sans-serif";
		lines = [""];
		for (const word of text.split(/\s+/u)) {
			const candidate = (lines.at(-1) + " " + word).trim();
			if (lines.at(-1) && ctx.measureText(candidate).width > w) {
				lines.push(word);
			} else {
				lines[lines.length - 1] = candidate;
			}
		}
		if (lines.length * size * 1.1 <= maxHeight || size < 6) {
			break;
		}
		size *= 0.88;
	}
	lines.forEach((s, i) =>
		label(
			ctx,
			s,
			x,
			y + (i - (lines.length - 1) * 0.5) * size * 1.08,
			size,
			color,
			center ? "center" : "left",
			font,
			w,
		),
	);
}
function cover(
	ctx: Pen,
	img: Picture,
	x: number,
	y: number,
	w: number,
	h: number,
	pan: number,
	zoom: number,
) {
	const ratio = Math.max(w / img.width, h / img.height) * zoom;
	const sw = w / ratio,
		sh = h / ratio;
	paintImage(ctx, img, (img.width - sw) * pan, (img.height - sh) * 0.46, sw, sh, x, y, w, h);
}
function print(
	ctx: Pen,
	img: Picture,
	x: number,
	y: number,
	w: number,
	h: number,
	rotation: number,
	t: number,
	paperEdge: string,
	number: string,
) {
	const pad = 0.027 * Math.min(w, h);
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(rotation);
	rect(ctx, -w / 2 + pad, -h / 2 + pad * 1.5, w, h, "#04192033");
	rect(ctx, -w / 2, -h / 2, w, h, paperEdge);
	cover(
		ctx,
		img,
		-w / 2 + pad,
		-h / 2 + pad,
		w - pad * 2,
		h - pad * 4,
		0.45 + (t - 0.5) * 0.11,
		1.04 + t * 0.03,
	);
	const right = rotation > 0;
	label(
		ctx,
		number,
		right ? w / 2 - pad : -w / 2 + pad,
		h / 2 - pad * 1.6,
		pad * 1.35,
		ink,
		right ? "right" : "left",
	);
	ctx.restore();
}
function album(
	ctx: Pen,
	images: Array<Picture | null>,
	page: StudioPage,
	t: number,
	w: number,
	h: number,
	entrance: number,
) {
	const { order, text, style, motion } = page,
		portrait = w < h,
		short = Math.min(w, h),
		wide = w / h > 1.3;
	function photo(slot: number) {
		const image = images[slot];
		if (!image) {
			throw new Error("Missing photo slot " + slot);
		}
		return image;
	}
	const [first, second] = photoSlots(page, images.length);
	if (first === undefined) {
		throw new Error("Missing photo slot");
	}
	const pan = 0.5 + (order % 2 ? 1 : -1) * (t - 0.5) * motion * 0.68;
	const id = String(order + 1).padStart(2, "0");
	if (second !== undefined && order % 3 === 1) {
		const next = String(second + 1).padStart(2, "0");
		rect(ctx, 0, 0, w, h, paper);
		for (let i = 0; i < 1400; i++) {
			const s = short * (0.0007 + random(i) * 0.002);
			rect(ctx, random(i * 17) * w, random(i * 36) * h, s, s, "#694c3328");
		}
		const vertical = !wide;
		// Leave the bottom fifth clear for a two-line caption, even during entry.
		const dy = (1 - entrance) * short * (vertical ? 0.07 : 0.018);
		if (vertical) {
			print(
				ctx,
				photo(second),
				w * 0.61,
				h * 0.334 + dy,
				w * 0.605,
				h * 0.41,
				0.079 - 0.03 * t,
				t,
				paper,
				next,
			);
			print(
				ctx,
				photo(first),
				w * 0.37,
				h * 0.536 - dy,
				w * 0.606,
				h * 0.428,
				-0.097 + 0.04 * t,
				t,
				"#fffcf2",
				id,
			);
		} else {
			print(
				ctx,
				photo(second),
				w * 0.694,
				h * 0.447 + dy,
				w * 0.403,
				h * 0.589,
				0.086 - 0.03 * t,
				t,
				paper,
				next,
			);
			print(
				ctx,
				photo(first),
				w * 0.308,
				h * 0.442 - dy,
				w * 0.44,
				h * 0.605,
				-0.085 + 0.04 * t,
				t,
				"#fffcf2",
				id,
			);
		}
		rect(ctx, w * 0.07, h * 0.061, short * 0.12, short * 0.011, "#cd482b");
		label(
			ctx,
			id + "   /   " + String(page.count).padStart(2, "0"),
			w * 0.93,
			h * 0.067,
			short * 0.023,
			ink,
			"right",
		);
		heading(
			ctx,
			text,
			w * 0.5,
			h * 0.886,
			w * 0.88,
			h * 0.14,
			short * 0.084,
			ink,
			"Displaynormal",
			true,
		);
		return;
	}
	if (second !== undefined) {
		const seam = Math.round((portrait ? h : w) * (0.535 + 0.04 * t)),
			gap = Math.round(short * 0.009);
		rect(ctx, 0, 0, w, h, paper);
		if (portrait) {
			cover(ctx, photo(second), 0, 0, w, seam - gap, pan, 1.07);
			cover(ctx, photo(first), 0, seam, w, h - seam, 1 - pan, 1.08);
		} else {
			cover(ctx, photo(first), 0, 0, seam - gap, h, pan, 1.07);
			cover(ctx, photo(second), seam, 0, w - seam, h, 1 - pan, 1.08);
		}
	} else {
		// Transparent photos must not retain pixels from an earlier frame.
		rect(ctx, 0, 0, w, h, paper);
		cover(ctx, photo(first), 0, 0, w, h, pan, 1.02 + motion * t * 0.17);
	}
	if (!text) {
		return;
	}
	const shade = ctx.createLinearGradient(0, h * 0.32, 0, h);
	shade.addColorStop(0, "#03111800");
	shade.addColorStop(1, "#031118d9");
	rect(ctx, 0, 0, w, h, shade);
	const base = h * 0.79 + (1 - entrance) * 0.035 * h;
	label(
		ctx,
		id + "   /   " + String(page.count).padStart(2, "0"),
		w * 0.068,
		base - h * 0.158,
		short * 0.027,
		paper,
	);
	rect(ctx, w * 0.068, base - h * 0.125, short * 0.13, short * 0.006, page.palette[2]);
	heading(
		ctx,
		text,
		w * 0.063,
		base,
		w * 0.873,
		h * 0.218,
		short * (wide ? 0.137 : 0.13),
		paper,
		style === "pixel" ? "Pixel" : style === "type" ? "Jakarta800" : "Displaynormal",
	);
}
function scenery(ctx: Pen, page: StudioPage, t: number, w: number, h: number) {
	const [base, light, sun] = page.palette;
	const n = page.order * 97,
		unit = Math.min(w, h);
	rect(ctx, 0, 0, w, h, base);
	const wash = ctx.createLinearGradient(0, 0, 0, h);
	wash.addColorStop(0, base);
	wash.addColorStop(1, sun);
	rect(ctx, 0, 0, w, h, wash);
	const drift = (t - 0.5) * page.motion;
	const x = w * (0.62 + Math.sin(n) * 0.14) + unit * drift * 0.1;
	circle(ctx, x, h * (0.42 + 0.05 * Math.cos(n) - drift * 0.08), unit * 0.196, light);
	if (page.topic === "type") {
		for (let i = 0; i < 7; i++) {
			ctx.beginPath();
			ctx.arc(w * 0.93, h * 0.61, unit * (i * 0.105 + 0.13 + 0.04 * Math.sin(t * tau + i)), 0, tau);
			ctx.lineWidth = unit * 0.025;
			ctx.strokeStyle = i % 2 ? base : light;
			ctx.stroke();
		}
		rect(ctx, 0, 0, w, h, base + "ad");
		return;
	}
	if (page.topic === "city") {
		for (let j = 0; j < 3; j++) {
			for (let i = -3; i < 22; i++) {
				const a = i + 50 * j + n;
				const bw = w / 16,
					bh = h * (0.12 + random(a) * 0.37);
				const left = (i - drift * (j + 1)) * bw,
					top = h - bh - j * -h * 0.063;
				rect(ctx, left, top, bw + 1, h, base);
				rect(ctx, left, top, bw * 0.14, h, light + "19");
				for (let q = 0; q < 7; q++) {
					if (random(a + q) > 0.42) {
						rect(ctx, left + bw * 0.24, top + bw * (q * 0.47 + 0.23), bw * 0.38, bw * 0.12, sun);
					}
				}
			}
		}
	} else {
		const waves = page.topic === "sea";
		for (let j = 0; j < 7; j++) {
			ctx.beginPath();
			ctx.moveTo(-2, h + 2);
			for (let i = -2; i < w + 6; i += 2) {
				const v = i / w + drift * (j + 1) * 0.042;
				const bend = waves
					? Math.sin(v * 14 + j + t * 3) * 0.016 + Math.cos(v * 9 + j) * 0.024
					: -Math.abs(Math.sin(v * 4 + j * 5 + n) + Math.sin(v * 13 + j * 0.6) * 0.25) * 0.153 -
						0.013 * Math.cos(v * 79 + j);
				ctx.lineTo(i, h * ((waves ? 0.518 : 0.586) + j * 0.057 + bend));
			}
			ctx.lineTo(w + 3, h + 2);
			ctx.closePath();
			ctx.fillStyle = base;
			ctx.globalAlpha = 0.46 + j * 0.09;
			ctx.fill();
			ctx.globalAlpha = 1;
			ctx.strokeStyle = light + "44";
			ctx.lineWidth = unit * 0.002;
			ctx.stroke();
		}
	}
	rect(ctx, 0, h * 0.93, w, h * 0.07, base);
}
export function studioPainter(createCanvas: CanvasFactory) {
	const plates = new Map<boolean, ReturnType<typeof makeRotaryPlate>>();
	return (
		canvas: Surface,
		shot: { studio: StudioPage },
		index: number,
		frames: number,
		fps: number,
		images: Array<Picture | null> = [],
		{ captions = true } = {},
	) => {
		const page = captions ? shot.studio : { ...shot.studio, text: "" };
		const ctx = context2D(canvas),
			w = canvas.width,
			h = canvas.height,
			unit = Math.min(w, h);
		const t = index / Math.max(1, frames - 1),
			entry = ease((index + 1) / Math.min(0.4 * fps, frames * 0.35));
		ctx.save();
		try {
			if (images.length) {
				album(ctx, images, page, t, w, h, entry);
			} else if (page.topic === "rotary") {
				const french = page.language === "fr";
				let drawPlate = plates.get(french);
				if (!drawPlate) {
					drawPlate = makeRotaryPlate(createCanvas, french);
					plates.set(french, drawPlate);
				}
				const plate = drawPlate((page.startFrame + index) / fps);
				const captionHeight = page.text.trim() ? h * rotaryCaptionFraction : 0;
				const plateHeight = h - captionHeight;
				const factor = Math.min(w / plate.width, plateHeight / plate.height);
				rect(ctx, 0, 0, w, h, page.palette[0]);
				// A smaller raster must sample every row of the instrument labels.
				// The final pixel grid still scales up with nearest-neighbour sampling.
				ctx.imageSmoothingEnabled = factor < 1;
				paintImage(
					ctx,
					plate,
					Math.round((w - plate.width * factor) / 2),
					Math.round((plateHeight - plate.height * factor) / 2),
					Math.round(plate.width * factor),
					Math.round(plate.height * factor),
				);
				if (captionHeight) {
					heading(
						ctx,
						page.text,
						w / 2,
						plateHeight + captionHeight / 2,
						w * 0.9,
						captionHeight * 0.82,
						unit * 0.048,
						page.palette[1],
						page.style === "pixel" ? "Pixel" : "Jakarta800",
						true,
					);
				}
			} else if (
				page.topic === "sea" &&
				page.style === "cinema" &&
				page.palette.every((value: string, i: number) => value === coastPalette[i])
			) {
				coast(ctx, page, t, w, h);
				ctx.shadowColor = "#4a172d55";
				ctx.shadowOffsetY = unit * 0.005;
				ctx.shadowBlur = unit * 0.024;
				heading(
					ctx,
					page.text,
					w * 0.5,
					h * (0.226 + (1 - entry) * 0.022),
					w * 0.86,
					h * 0.3,
					unit * (page.order ? 0.101 : 0.146),
					"#fff5dc",
					"Displaynormal",
					true,
				);
			} else {
				const [base, light, accent] = page.palette,
					type = page.style === "type" || page.topic === "type",
					pixel = page.style === "pixel";
				const family = pixel ? "Pixel" : type ? "Jakarta800" : "Displaynormal";
				scenery(ctx, page, t, w, h);
				if (!captions) {
					return;
				}
				const title = page.text || String(page.order + 1).padStart(2, "0");
				const y = (type ? 0.5 : 0.8) * h + (1 - entry) * unit * 0.08;
				if (!type) {
					const fade = ctx.createLinearGradient(0, h * 0.5, 0, h);
					fade.addColorStop(0, base + "00");
					fade.addColorStop(1, base);
					rect(ctx, 0, 0, w, h, fade);
				}
				label(
					ctx,
					String(page.order + 1).padStart(2, "0") + " / " + String(page.count).padStart(2, "0"),
					w * 0.075,
					h * 0.09,
					unit * 0.029,
					light,
					"left",
					pixel ? "Pixel" : "Jakarta800",
				);
				rect(ctx, w * 0.076, h * 0.131, unit * 0.145, unit * 0.007, accent);
				heading(
					ctx,
					pixel ? title.toUpperCase() : title,
					w * 0.073,
					y,
					w * 0.849,
					h * (type ? 0.6 : 0.29),
					unit * (pixel ? 0.076 : type ? 0.158 : 0.126),
					light,
					family,
				);
			}
			if (page.order && page.topic !== "rotary" && entry < 1) {
				if (page.cut === "fade") {
					rect(
						ctx,
						0,
						0,
						w,
						h,
						page.palette[0] +
							Math.round((1 - entry) * 255)
								.toString(16)
								.padStart(2, "0"),
					);
				}
				if (page.cut === "slide") {
					rect(ctx, w * entry, 0, w * (1 - entry), h, page.palette[2]);
				}
			}
		} finally {
			ctx.restore();
		}
	};
}
