import type { Canvas, SKRSContext2D as Pen } from "@napi-rs/canvas";
import type { Movie, Visual } from "../domain/composition.ts";
import type { Photos } from "./photos.ts";
import { studioPainter } from "../../lab/domain/studio-painter.ts";
import { pixelGrid } from "../../lab/domain/studio.ts";
import { gradeCPU } from "../../lab/domain/pixel.ts";
import { createCanvas } from "./canvas.ts";
import { drawTooth } from "./tooth/scene.ts";
import { drawGuide } from "./guide.ts";
import { drawRotary } from "./rotary/scene.ts";
import { drawTiers } from "./tiers.ts";
import { drawRanking } from "./ranking.ts";
import { drawPercentages } from "./percentages.ts";
import { films, paintScene, frames as sourceFrames } from "../../lab/films.ts";
import { ease, rect, circle, path, gradient } from "../../lab/domain/drawing.ts";
import {
	theme,
	limits,
	timeline,
	frameSegment,
	inspect,
	visiblePhotoIds,
} from "../domain/composition.ts";

const catalog = new Map(films.map((film) => [film.id, film]));
const tau = 2 * Math.PI;
function textBox(
	ctx: Pen,
	text: string | undefined,
	x: number,
	y: number,
	w: number,
	h: number,
	size: number,
	color: string,
	bold = true,
) {
	if (!text) {
		return;
	}
	let lines: Array<string> = [];
	const measure = () => ctx.measureText(lines.at(-1) ?? "").width;
	const minimum = Math.min(size, Math.max(1, size * 0.4));
	for (; size >= minimum; size *= 0.93) {
		ctx.font = (bold ? "bold " : "") + size + "px DejaVu Sans, sans-serif";
		lines = [""];
		for (const word of text.split(/\s+/)) {
			const last = lines.at(-1);
			lines[lines.length - 1] = last ? last + " " + word : word;
			if (last && measure() > w) {
				lines[lines.length - 1] = last;
				lines.push(word);
			}
		}
		if (lines.length * size * 1.23 <= h) {
			break;
		}
	}
	ctx.fillStyle = color;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	const lineHeight = Math.min(size * 1.23, h / lines.length);
	const fontSize = Math.min(size, lineHeight * 0.85);
	ctx.font = (bold ? "bold " : "") + fontSize + "px DejaVu Sans, sans-serif";
	for (const [index, line] of lines.entries()) {
		ctx.fillText(line, x, y + (index - (lines.length - 1) / 2) * lineHeight, w);
	}
}
function graphic(
	ctx: Pen,
	shot: Visual & typeof theme,
	width: number,
	height: number,
	phase: number,
) {
	const { ink, accent, background } = shot;
	const radius = Math.min(width * 0.34, height * 0.158);
	const centerX = width / 2,
		centerY = height * 0.53;
	ctx.save();
	ctx.translate(centerX, centerY);
	ctx.scale(radius / 100, radius / 100);
	if (shot.graphic === "bars") {
		const values = shot.values ?? [5, 7, 4, 11, 9];
		const step = 220 / values.length;
		path(
			ctx,
			[
				[-113, 82],
				[113, 82],
			],
			ink,
			1,
		);
		values.forEach((value, i) => {
			const bar = (value / Math.max(...values)) * 145 * ease(phase * 3 - i / values.length);
			const x = -110 + i * step;
			rect(ctx, x + 3, 80 - bar, step - 6, bar, i === values.length - 1 ? accent : ink, 2);
			textBox(ctx, String(value), x + step / 2, 67 - bar, step - 5, 20, 13, ink);
		});
	} else if (shot.graphic === "wave") {
		for (let wave = 0; wave < 4; wave++) {
			const points = Array.from({ length: 121 }, (_, i) => [
				i * 2 - 120,
				14 * wave -
					21 +
					(27 + 6 * wave) *
						Math.cos(i * 0.085 - phase * tau * 2 + wave * 0.42) *
						Math.sin((i * Math.PI) / 120),
			]);
			path(ctx, points, wave === 0 ? ink : accent, 2.4);
		}
	} else if (shot.graphic !== "none") {
		for (let orbit = 0; orbit < 3; orbit++) {
			const radius = 50 + orbit * 28,
				angle = phase * tau * (1.22 - orbit * 0.3) + orbit * 1.65;
			ctx.strokeStyle = ink + "47";
			ctx.lineWidth = 1.3;
			ctx.beginPath();
			ctx.arc(0, 0, radius, 0, tau);
			ctx.stroke();
			circle(
				ctx,
				radius * Math.cos(angle),
				radius * Math.sin(angle),
				6 + orbit * 3,
				orbit === 1 ? accent : ink,
			);
		}
		circle(ctx, 0, 0, 31 + 3 * Math.sin(phase * 2 * tau), accent);
		circle(ctx, 0, 0, 14, background);
	}
	ctx.restore();
}
const paintStudio = studioPainter(createCanvas);
const grids = new WeakMap<Canvas, Canvas>();
export function shotPhotos(ids: Array<string | null> | undefined, photos?: Photos) {
	if (!ids) {
		return [];
	}
	return ids.map((id, index: number) => {
		if (id === null) {
			return null;
		}
		const image = photos?.get(id);
		if (!image) {
			throw new Error("Missing photo for slot " + (index + 1));
		}
		return image;
	});
}
export function drawFrame(
	canvas: Canvas,
	source: Visual,
	index: number,
	count: number,
	fps: number,
	images: ReturnType<typeof shotPhotos> = [],
) {
	if (source.studio?.style !== "pixel" && source.rotary?.style !== "pixel") {
		drawLayers(canvas, source, index, count, fps, images);
		return;
	}
	const { width, height } = pixelGrid(
		canvas.width,
		canvas.height,
		images.length ? undefined : source.studio,
	);
	let small = grids.get(canvas);
	if (!small || small.width !== width || small.height !== height) {
		small = createCanvas(width, height);
		grids.set(canvas, small);
	}
	drawLayers(small, source, index, count, fps, images);
	const raster = small.getContext("2d"),
		bytes = raster.getImageData(0, 0, width, height);
	gradeCPU(
		bytes.data,
		new Uint32Array(bytes.data.buffer, bytes.data.byteOffset, bytes.data.byteLength / 4),
		width,
		height,
	);
	raster.putImageData(bytes, 0, 0);
	const ctx = canvas.getContext("2d");
	ctx.save();
	ctx.imageSmoothingEnabled = false;
	ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
	ctx.restore();
}
function drawLayers(
	canvas: Canvas,
	source: Visual,
	index: number,
	count: number,
	fps: number,
	images: ReturnType<typeof shotPhotos>,
) {
	const { width: w, height: h } = canvas;
	const ctx = canvas.getContext("2d");
	const shot = { ...theme, ...source };
	const time = index / fps,
		phase = index / Math.max(1, count - 1);
	ctx.save();
	rect(ctx, 0, 0, w, h, shot.background);
	if (shot.studio) {
		paintStudio(canvas, { studio: shot.studio }, index, count, fps, images);
	} else if (
		shot.percentages ||
		shot.ranking ||
		shot.tiers ||
		shot.tooth ||
		shot.guide ||
		shot.rotary
	) {
		ctx.save();
		ctx.scale(w / 720, h / 1280);
		if (shot.rotary) {
			drawRotary(ctx, shot.rotary, time, shot.seconds, fps);
		} else if (shot.guide) {
			drawGuide(ctx, shot.guide, time, shot.seconds);
		} else if (shot.tooth) {
			drawTooth(ctx, shot.tooth, time, shot.seconds);
		} else if (shot.tiers) {
			drawTiers(ctx, shot.tiers, time);
		} else if (shot.ranking) {
			drawRanking(ctx, shot.ranking, time);
		} else if (shot.percentages) {
			drawPercentages(ctx, shot.percentages, time, shot.seconds);
		}
		ctx.restore();
	} else if (shot.scene) {
		const film = catalog.get(shot.scene);
		if (!film) {
			throw new Error("Unknown catalog animation");
		}
		const scale = Math.min(w / 720, h / 1280);
		ctx.save();
		ctx.translate((w - 720 * scale) / 2, (h - 1280 * scale) / 2);
		ctx.scale(scale, scale);
		paintScene(ctx, 720, 1280, film, Math.floor((index * sourceFrames) / count));
		ctx.restore();
	} else {
		const unit = Math.min(w, h);
		const accent = shot.accent;
		rect(ctx, 0, 0, w, h, gradient(ctx, 0, h, [accent + "21", accent + "00"]));
		rect(ctx, 0.09 * w, 0.059 * h, 0.82 * w, Math.max(1, h * 0.002), shot.ink + "42");
		rect(ctx, 0.09 * w, 0.059 * h, 0.82 * w * phase, Math.max(2, h * 0.003), accent);
		textBox(ctx, shot.label, w * 0.5, h * 0.115, w * 0.82, h * 0.055, unit * 0.035, accent);
		textBox(
			ctx,
			shot.title,
			w * 0.5,
			h * (0.236 + 0.02 * (1 - ease(phase * 6))),
			w * 0.85,
			h * 0.17,
			unit * 0.093,
			shot.ink,
		);
		graphic(ctx, shot, w, h, phase);
		textBox(ctx, shot.body, w * 0.5, h * 0.78, w * 0.82, h * 0.137, unit * 0.052, shot.ink, false);
	}
	for (const layer of shot.layers ?? []) {
		const start = layer.start ?? 0,
			end = layer.end ?? shot.seconds;
		if (time < start || time >= end) {
			continue;
		}
		const progress = ease((time - start) / (end - start));
		const x = w * (layer.x + ((layer.toX ?? layer.x) - layer.x) * progress);
		const y = h * (layer.y + ((layer.toY ?? layer.y) - layer.y) * progress);
		const width = w * layer.width,
			height = h * layer.height;
		if (layer.type === "text") {
			textBox(ctx, layer.text, x, y, width, height, height * 0.78, layer.color);
		} else if (layer.type === "box") {
			rect(
				ctx,
				x - width / 2,
				y - height / 2,
				width,
				height,
				layer.color,
				Math.min(width, height) * 0.1,
			);
		} else {
			circle(ctx, x, y, Math.min(width, height) / 2, layer.color);
		}
	}
	if (shot.caption) {
		const top = shot.scene ? 0.773 : 0.87;
		rect(ctx, w * 0.05, h * top, w * 0.9, h * 0.098, "#071321", h * 0.01);
		textBox(
			ctx,
			shot.caption,
			w * 0.5,
			h * (top + 0.049),
			w * 0.85,
			h * 0.09,
			Math.min(w, h) * 0.044,
			"#FFFFFF",
		);
	}
	if (shot.transition === "fade") {
		ctx.globalAlpha =
			1 - ease(Math.min(index, count - 1 - index) / Math.max(1, Math.min(fps * 0.3, count * 0.22)));
		rect(ctx, 0, 0, w, h, "#000000");
	}
	ctx.restore();
}
function snapshot(movie: Movie, index: number, width: number, photos?: Photos) {
	const item = frameSegment(movie, index);
	const canvas = createCanvas(width, Math.round((width * movie.height) / movie.width));
	const images = shotPhotos(visiblePhotoIds(movie, item.shot), photos);
	drawFrame(canvas, item.shot, index - item.start, item.frames, movie.fps, images);
	return canvas;
}
function imageResult(canvas: Canvas) {
	return { mimeType: "image/jpeg", data: canvas.toBuffer("image/jpeg", 90).toString("base64") };
}
export function preview(movie: Movie, frame: number, photos?: Photos) {
	return {
		...imageResult(
			snapshot(
				movie,
				frame,
				Math.min(
					limits.previewWidth,
					Math.round((limits.previewWidth * 2 * movie.width) / movie.height),
				),
				photos,
			),
		),
		frame,
	};
}
function pixels(canvas: Canvas) {
	const small = createCanvas(24, 32);
	small.getContext("2d").drawImage(canvas, 0, 0, 24, 32);
	const rgba = small.data();
	return Array.from({ length: 768 }, (_, i) =>
		Math.round((rgba[i * 4] * 3 + rgba[i * 4 + 1] * 6 + rgba[i * 4 + 2]) / 10),
	);
}
function distance(before: Array<number>, after: Array<number>) {
	return before.reduce((sum, value, i) => sum + Math.abs(value - after[i]), 0) / before.length;
}
export function storyboard(movie: Movie, other?: Movie, photos?: Photos) {
	const width = Math.min(
		limits.reviewWidth,
		Math.round((limits.reviewWidth * 1.8 * movie.width) / movie.height),
	);
	const height = Math.round((width * movie.height) / movie.width);
	const columns = other ? 2 : limits.reviewSamples;
	const first = timeline(movie),
		second = other ? timeline(other) : [];
	const ids = [...new Set([...first, ...second].map((segment) => segment.shot.id))];
	const rows = ids.length;
	const sheet = createCanvas(columns * width, rows * (height + 27));
	const ctx = sheet.getContext("2d");
	rect(ctx, 0, 0, sheet.width, sheet.height, "#122034");
	const samples = [],
		issues: Array<{
			shot: string;
			frame?: number;
			code: string;
			message: string;
			fixed?: boolean;
		}> = inspect(movie).issues;
	let previous = null;
	for (const [row, id] of ids.entries()) {
		const item = first.find((segment) => segment.shot.id === id);
		const match = second.find((segment) => segment.shot.id === id);
		for (let column = 0; column < columns; column++) {
			const segment = column === 1 && other ? match : item;
			if (!segment) {
				continue;
			}
			const frame =
				segment.start + Math.floor(segment.frames * (other ? 0.5 : (column + 0.5) / columns));
			const picture = snapshot(column === 1 && other ? other : movie, frame, width, photos);
			const values = pixels(picture);
			const delta = previous ? Number(distance(previous, values).toFixed(2)) : null;
			const spread = Math.max(...values) - Math.min(...values);
			if (!other && spread < 9) {
				issues.push({
					shot: segment.shot.id,
					frame,
					code: "blank",
					message: "Nearly uniform frame",
				});
			}
			if (!other && column > 0 && delta !== null && delta < 0.3 && segment.frames > movie.fps) {
				issues.push({
					shot: segment.shot.id,
					frame,
					code: "static",
					message: "Little motion between samples",
				});
			}
			if (!other && column > 0 && delta !== null && delta > 130) {
				issues.push({
					shot: segment.shot.id,
					frame,
					code: "jump",
					message: "Large brightness change between samples",
				});
			}
			previous = values;
			samples.push({ shot: segment.shot.id, frame, spread, delta });
			const x = column * width,
				y = row * (height + 27);
			const scale = Math.min(width / picture.width, height / picture.height);
			const w = picture.width * scale,
				h = picture.height * scale;
			ctx.drawImage(picture, x + (width - w) / 2, y + (height - h) / 2, w, h);
			textBox(
				ctx,
				(other ? (column ? "B  " : "A  ") : "") + segment.shot.id + "  /  " + frame,
				x + width / 2,
				y + height + 13,
				width - 8,
				20,
				12,
				"#F1F4FA",
			);
		}
	}
	return { ...imageResult(sheet), samples, issues };
}
