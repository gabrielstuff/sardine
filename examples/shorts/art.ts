import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import { createCanvas } from "../../agent/engine/canvas.ts";
import { seededRandom, tau } from "../../lab/domain/drawing.ts";
import type { Cut, Cue } from "./studio.ts";

export const width = 720,
	height = 1280;
const ink = "#081c31",
	cream = "#fff4d8",
	coral = "#ff693c",
	mint = "#60ead1",
	sea = "#08786f";
const { sin, cos, round } = Math;
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const clock = (s: number) =>
	Math.floor(round(s) / 60) + ":" + String(round(s) % 60).padStart(2, "0");
const number = (n: number) => String(n).padStart(2, "0");
function label(
	p: Pen,
	x: number,
	y: number,
	text: string,
	size: number,
	color: string,
	mono = false,
	align: CanvasTextAlign = "left",
	limit = 615,
) {
	const font = (size: number) =>
		mono ? size + "px DejaVu Sans Mono" : "bold " + size + "px DejaVu Sans";
	p.font = font(size);
	const length = p.measureText(text).width;
	if (length > limit) {
		p.font = font(Math.max(1, Math.floor((size * limit) / length)));
	}
	p.textBaseline = "middle";
	p.textAlign = align;
	p.fillStyle = color;
	p.fillText(text, x, y);
}

function water() {
	const canvas = createCanvas(180, 320),
		pen = canvas.getContext("2d");
	const pixels = pen.createImageData(180, 320);
	for (let y = 0; y < 320; y++) {
		for (let x = 0; x < 180; x++) {
			const rays = Math.max(0, cos((x + y * 0.32) * 0.12) + 0.4 * sin((x + y * 0.3) * 0.51));
			const fade =
				(0.6 + 0.4 * rays) * Math.exp(-((x - 80 + y * 0.2) ** 2 / 7000 + (y - 105) ** 2 / 12_500));
			pixels.data.set([5 + fade * 3, 17 + fade * 63, 40 + fade * 71, 255], 4 * (y * 180 + x));
		}
	}
	pen.putImageData(pixels, 0, 0);
	return canvas;
}
const background = water();
const particles = Array.from({ length: 130 }, (_, i) =>
	[180, 320, 20].map((v, j) => Math.floor(v * seededRandom(42 + 3 * i + j))),
);
function ocean(p: Pen, n: number) {
	p.drawImage(background, 0, 0);
	for (const [x, base, k] of particles) {
		const y = (Math.floor(base - n * (0.025 + 0.006 * k)) + 320) % 320;
		if (k === 1) {
			p.fillStyle = "#82bed0";
			p.fillRect(x - 1, y, 3, 1);
			p.fillRect(x, y - 1, 1, 3);
		} else {
			p.fillStyle = k > 8 ? "#15516a" : "#10304b";
			p.fillRect(x, y, 1, 1);
		}
	}
	for (const [layer, color] of ["#0b3249", "#08253e", "#051227"].entries()) {
		p.fillStyle = color;
		for (let i = 0; i < 180; i++) {
			const y = Math.trunc(246 + layer * 17 + 10 * sin(i / 17 + layer) + 4 * cos(i * 0.32));
			p.fillRect(i, y, 1, 320 - y);
			if (i % 3 === 0) {
				const length = (4 + 30 * (Math.abs(90 - i) / 90) ** 3) * (0.8 + 0.2 * sin(i * 42));
				for (let j = 0; j < length; j++) {
					p.fillRect(i + round(1.7 * sin(j * 0.17 + n * 0.03 + i)), y - j, 2, 1);
				}
			}
		}
	}
}
function fish(p: Pen, x: number, y: number, scale: number, phase: number, warm = false) {
	const point = (a: number, b: number): [number, number] => {
		const sway = 3.1 * (1 - a / 51) ** 2 * sin(phase - a * 0.11);
		return [round(x + (a - 26) * scale), round(y + scale * (b + sway))];
	};
	function polygon(color: string, ...points: Array<[number, number]>) {
		p.fillStyle = color;
		p.beginPath();
		for (const [a, b] of points) {
			p.lineTo(...point(a, b));
		}
		p.closePath();
		p.fill();
	}
	const [dark, mid, light] = warm ? ["#be3031", coral, "#ffba61"] : ["#076887", "#22b6bf", mint];
	polygon(dark, [13, 0], [0, -8], [4, 0], [0, 7]);
	polygon(mid, [1, -7], [12, 0], [5, -1]);
	polygon(mid, [21, -5], [24, -11], [33, -6]);
	polygon(dark, [23, 5], [21, 10], [32, 6]);
	polygon(mid, [9, 0], [22, -6], [36, -7], [45, -5], [51, 0], [43, 5], [30, 7], [20, 5]);
	polygon(light, [12, 0], [25, -4], [39, -4], [46, -3], [50, 0], [27, 3]);
	polygon(cream, [15, 1], [39, 0], [50, 0], [42, 4], [30, 6], [22, 4]);
	polygon(dark, [29, 0], [36, 0], [30, 4], [25, 4]);
	if (scale > 0.65) {
		p.strokeStyle = dark;
		p.beginPath();
		for (let a = 19; a <= 31; a += 4) {
			p.moveTo(...point(a, -2));
			p.lineTo(...point(a + 2, -1));
		}
		p.moveTo(...point(39, -4));
		p.lineTo(...point(37, 0));
		p.lineTo(...point(39, 4));
		p.stroke();
	}
	for (const [r, color] of [
		[2.4, cream],
		[1.5, ink],
	] as const) {
		p.fillStyle = color;
		p.beginPath();
		p.arc(...point(44, -1.7), Math.max(1, round(r * scale)), 0, tau);
		p.fill();
	}
}
function bars(p: Pen, videos: Cut["videos"], t: number, total: number) {
	label(p, 46, 184, clock(total * smooth(t / 41)), 128, ink, false, "left", 362);
	label(p, 428, 201, "TOTAL", 26, sea, true);
	label(p, 428, 235, "MIN / SEC", 19, sea, true);
	for (let j = 0; j < 5; j++) {
		const x = 120 + j * 110;
		p.fillStyle = "#d8d1bd";
		p.fillRect(x, 315, 2, 601);
		label(p, x, 289, j * 30 + "s", 18, ink, true, "center");
	}
	const order = videos.toSorted((a, b) => b.seconds - a.seconds);
	for (const [i, video] of videos.entries()) {
		const { seconds } = video;
		const y = round(345 + 60 * (i + (order.indexOf(video) - i) * smooth((t - 60 - i * 1.9) / 31)));
		const length = ((seconds * 110) / 30) * smooth((t - i * 1.7) / 32);
		p.fillStyle = seconds > 100 ? "#cf4921" : sea;
		p.fillRect(120, y - 14, length, 28);
		if (t < 62 || t > 106) {
			label(p, 48, y, number(i + 1), 21, ink, true);
			if (length) {
				label(p, 132 + length, y, clock(seconds), 21, ink, true);
			}
		}
	}
	label(p, 46, 964, "CLIP NUMBER  /  DURATION", 18, sea, true);
}
export function artist(videos: Cut["videos"]) {
	const canvas = createCanvas(width, height),
		p = canvas.getContext("2d");
	const low = createCanvas(180, 320),
		pixels = low.getContext("2d");
	p.imageSmoothingEnabled = false;
	const total = videos.reduce((s, v) => s + v.seconds, 0);
	const giants = videos.filter((v) => v.seconds > 100);
	const pair = giants.reduce((s, v) => s + v.seconds, 0);
	return (n: number, cue?: Cue) => {
		const paper = n >= 120 && n < 300,
			t = n - 300;
		if (paper) {
			p.fillStyle = "#f4edd9";
			p.fillRect(0, 0, width, height);
			bars(p, videos, n - 120, total);
		} else {
			ocean(pixels, n);
			if (n < 120) {
				for (let i = 0; i < 8; i++) {
					fish(
						pixels,
						25 + (i % 4) * 37 + 9 * sin(n * 0.04 + i),
						179 + Math.floor(i / 4) * 29 + 5 * sin(n * 0.06 + i),
						0.51,
						n * 0.21 + i,
					);
				}
				for (let i = 0; i < 2; i++) {
					fish(
						pixels,
						63 + i * 45 + 15 * sin(n * 0.041 + i * 1.6) - 12 * (1 - smooth(n / 22)),
						106 + i * 40 + 3 * sin(n * 0.088 + i),
						1.66,
						n * 0.19 + i,
						true,
					);
				}
			} else if (n < 420) {
				for (let i = 0; i < 2; i++) {
					fish(
						pixels,
						86 + 17 * sin(t * 0.05 + i) - 170 * (1 - smooth((t - i * 60 + 4) / 23)),
						103 + i * 84 + 2 * sin(t * 0.08 + i),
						2.1,
						t * 0.16 + i,
						true,
					);
				}
			} else {
				for (let i = 0; i < 10; i++) {
					fish(
						pixels,
						18 + (i % 5) * 33 + 3 * sin(n * 0.045 + i),
						192 + Math.floor(i / 5) * 23 + 2 * sin(n * 0.06 + i),
						0.51,
						n * 0.22 + i,
						i < 2,
					);
				}
			}
			p.drawImage(low, 0, 0, width, height);
			if (n < 120) {
				label(p, 46, 169, "Ten Shorts.", 96, cream);
				label(p, 46, 266, "Two giants.", 96, coral);
			} else if (n < 420) {
				label(p, 46, 168, "Over 100s", 86, cream);
				for (const [i, video] of giants.entries()) {
					if (t < i * 60 + 6) {
						continue;
					}
					const y = 554 + i * 336;
					label(p, 48, y, number(videos.indexOf(video) + 1), 27, mint, true);
					label(p, 112, y, video.label, 44, cream, false, "left", 375);
					label(p, 611, y, clock(video.seconds), 32, mint, true, "right");
					p.fillStyle = "#185064";
					p.fillRect(48, y + 42, 563, 2);
				}
			} else {
				const share = ((100 * pair) / total) * smooth((n - 420) / 43);
				label(p, 46, 165, "Two clips take", 64, cream);
				label(p, 38, 303, share.toFixed(1) + "%", 169, coral);
				label(p, 49, 423, "OF THE TOTAL RUNTIME", 26, mint, true);
				for (let i = 0; i < 100; i++) {
					p.fillStyle = i < round(share) ? coral : mint;
					p.fillRect(round(51 + i * 5.7), 497, 4, 78);
				}
				for (const [x, align, seconds, title, color] of [
					[49, "left", pair, "TWO LONGEST", coral],
					[622, "right", total - pair, "OTHER EIGHT", mint],
				] as const) {
					label(p, x, 624, clock(seconds), 38, cream, true, align);
					label(p, x, 675, title, 18, color, true, align);
				}
			}
		}
		const fg = paper ? ink : cream;
		label(p, 48, 74, "S A R D I N E   /   01", 21, paper ? sea : mint, true);
		label(p, 628, 74, number(Math.floor(n / 30)) + " / 18s", 19, fg, true, "right");
		p.fillStyle = paper ? "#cdc6b4" : "#185064";
		p.fillRect(48, 110, 580, 2);
		p.fillStyle = coral;
		p.fillRect(48, 110, (580 * n) / 539, 4);
		if (cue) {
			const y = round(1041 + 14 * (1 - smooth((n - cue.start) / 6)));
			p.fillStyle = fg;
			p.beginPath();
			p.roundRect(40, y - 42, 601, 84, 16);
			p.fill();
			label(p, 341, y, cue.text, 36, paper ? cream : ink, false, "center", 563);
		}
		return Buffer.from(p.getImageData(0, 0, width, height).data.buffer);
	};
}
