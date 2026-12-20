import { elementAt } from "./sequence.ts";
import { context2D } from "./surface.ts";
import type { CanvasFactory } from "./surface.ts";
import { chamber, centre, wall, fraction } from "../../agent/engine/rotary/geometry.ts";
import { clamp, tau, path, rect, seededRandom as noise } from "./drawing.ts";
import { rotaryPlateSize, studio } from "./studio.ts";
const { width: W, height: H } = rotaryPlateSize;
type Point = [number, number];
const paletteColor = (index: number) => elementAt(studio.colors, index);
const q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.77);
export function makeRotaryPlate(createCanvas: CanvasFactory, fr: boolean) {
	const paper = createCanvas(W, H),
		pen = context2D(paper, true);
	const black = paletteColor(0),
		white = paletteColor(10),
		sand = paletteColor(13),
		blue = paletteColor(16),
		amber = paletteColor(22);
	const shade = ["#1a203c", "#171b35", "#151932", "#181c39"];
	const tints = [blue, paletteColor(23), amber, paletteColor(8)];
	const names = fr
		? ["ADMISSION", "COMPRESSION", "DÉTENTE", "ÉCHAPPEMENT"]
		: ["INTAKE", "COMPRESSION", "POWER", "EXHAUST"];
	const copy: Array<[string, string]> = fr
		? [
				["AIR + CARBURANT", "LE MÉLANGE ENTRE"],
				["LE VOLUME DIMINUE", "LA PRESSION MONTE"],
				["UNE ÉTINCELLE", "LE ROTOR EST POUSSÉ"],
				["LES GAZ BRÛLÉS", "SORTENT DU MOTEUR"],
				["TROIS CHAMBRES", "UN CYCLE PAR FACE"],
			]
		: [
				["FUEL + AIR", "THE MIXTURE ENTERS"],
				["VOLUME DECREASES", "PRESSURE RISES"],
				["A SPARK", "GAS PUSHES THE ROTOR"],
				["EXHAUST", "GASES LEAVE"],
				["THREE CHAMBERS", "ONE CYCLE PER FACE"],
			];
	const p = (x: number, y: number, n: number, m: number, c: string) =>
		rect(pen, Math.round(x), Math.round(y), n, m, c);
	function line(x: number, y: number, a: number, b: number, color: string) {
		x = Math.round(x);
		y = Math.round(y);
		a = Math.round(a);
		b = Math.round(b);
		const dx = Math.abs(a - x),
			dy = -Math.abs(b - y),
			sx = x < a ? 1 : -1,
			sy = y < b ? 1 : -1;
		let e = dx + dy;
		for (;;) {
			p(x, y, 1, 1, color);
			if (x === a && y === b) {
				break;
			}
			const two = e * 2;
			if (two >= dy) {
				e += dy;
				x += sx;
			}
			if (two <= dx) {
				e += dx;
				y += sy;
			}
		}
	}
	function stroke(pts: Array<Point>, color: string) {
		let prev = elementAt(pts, pts.length - 1);
		for (const v of pts) {
			line(prev[0], prev[1], v[0], v[1], color);
			prev = v;
		}
	}
	function shape(pts: Array<Point>, fill: string, outline = black) {
		path(pen, pts, fill);
		stroke(pts, outline);
	}
	function disc(x: number, y: number, r: number, fill: string) {
		for (let j = -r; j <= r; j++) {
			const h = Math.floor(Math.sqrt(r * r - j * j));
			p(x - h, y + j, h * 2 + 1, 1, fill);
		}
	}
	function text(s: string, x: number, y: number, tone: string, size = 8) {
		pen.font = size + "px Pixel, monospace";
		pen.fillStyle = tone;
		pen.textAlign = "center";
		pen.textBaseline = "alphabetic";
		pen.fillText(s, Math.round(x), Math.round(y) + size - 1);
	}
	function label(s: string, x: number, y: number, tone: string, sz = 8) {
		const w = s.length * sz + 10;
		const start = Math.round(x - w / 2);
		p(start - 1, y - 1, w + 2, sz + 10, black);
		p(start, y, w, sz + 8, tone);
		p(start + 1, y + 1, w - 2, sz + 6, black);
		text(s, x, y + 4, tone, sz);
	}
	function toothRing(
		x: number,
		y: number,
		r: number,
		n: number,
		a: number,
		fill: string,
		col: string,
	) {
		const pts: Array<Point> = [];
		for (let i = 0; i < n; i++) {
			for (let j = 0; j < 4; j++) {
				const u = a + (tau * (i + j / 4)) / n,
					rr = r + (j === 0 || j === 3 ? -1 : 1);
				pts.push([x + rr * Math.cos(u), y + rr * Math.sin(u)]);
			}
		}
		shape(pts, fill, col);
	}
	const shell = Array.from({ length: 160 }, (_, i): Point => {
		const a = (tau * i) / 160;
		return [116 * q(Math.cos(a)), 145 * q(Math.sin(a))];
	});
	const wallLine = Array.from({ length: 200 }, (_, i) => wall((tau * i) / 200));
	function front() {
		for (let i = 12; i >= 2; i -= 2) {
			shape(
				shell.map(([x, y]) => [x + i, y - 0.5 * i]),
				i % 4 ? paletteColor(4) : paletteColor(3),
				paletteColor(3),
			);
		}
		shape(shell, paletteColor(11));
		shape(
			shell.map(([x, y]) => [x * 0.99, y * 0.988 - 1]),
			sand,
			paletteColor(14),
		);
		for (let j = 0; j < 8; j++) {
			const cut: Array<Point> = [];
			const d = (j * tau) / 8;
			for (const radius of [1, 0.952]) {
				for (let i = 0; i <= 12; i++) {
					const u = d + 0.114 + 0.56 * (radius === 1 ? i / 12 : 1 - i / 12);
					cut.push([
						radius * 107 * Math.sign(Math.cos(u)) * Math.abs(Math.cos(u)) ** 0.81,
						radius * 134 * Math.sign(Math.sin(u)) * Math.abs(Math.sin(u)) ** 0.81,
					]);
				}
			}
			shape(cut, paletteColor(2), paletteColor(11));
			const x = 105 * Math.sign(Math.cos(d)) * Math.abs(Math.cos(d)) ** 0.8,
				y = 133 * Math.sign(Math.sin(d)) * Math.abs(Math.sin(d)) ** 0.8;
			disc(x, y, 4, paletteColor(14));
			disc(x, y, 3, paletteColor(2));
			p(x - 1, y - 2, 3, 2, paletteColor(5));
		}
		for (const s of [-1, 1]) {
			const pipe = [
				[-166, s * 132],
				[-134, s * 132],
				[-108, s * 79],
				[-78, s * 52],
			];
			for (const [w, color] of [
				[26, black],
				[23, paletteColor(7)],
				[20, paletteColor(4)],
				[16, paletteColor(1)],
			] as const) {
				path(pen, pipe, color, w);
			}
			const spark: Array<Point> = [
				[88, s * 16 - 7],
				[106, s * 16 - 7],
				[110, s * 16 - 4],
				[139, s * 16 - 4],
				[139, s * 16 + 4],
				[110, s * 16 + 4],
				[106, s * 16 + 7],
				[88, s * 16 + 7],
			];
			shape(spark, paletteColor(7));
			p(112, s * 16 - 3, 26, 2, paletteColor(9));
			p(111, s * 16 + 2, 28, 2, paletteColor(5));
			for (let i = 0; i < 5; i++) {
				p(93 + i * 3, s * 16 - 5, 1, 10, paletteColor(4));
			}
		}
		path(pen, wallLine, paletteColor(11), 5);
		path(pen, wallLine, black, 3);
		shape(wallLine, paletteColor(1));
	}
	function backdrop() {
		p(0, 0, W, H, paletteColor(1));
		for (let y = 0; y < H; y += 15) {
			for (let x = 0; x < W; x += 15) {
				p(x, y, 15, 15, elementAt(shade, ((x / 15) % 2) + 2 * ((y / 15) % 2)));
			}
		}
		for (let i = -5; i <= 5; i++) {
			line(135 + 18 * i, 363, 135 + 52 * i, H, paletteColor(1));
		}
		for (let i = 0; i <= 5; i++) {
			p(0, 364 + 5 * i * i, W, 1, paletteColor(1));
		}
		shape(
			[
				[47, 338],
				[223, 338],
				[236, 401],
				[214, 411],
				[56, 411],
				[34, 401],
			],
			paletteColor(2),
		);
		shape(
			[
				[56, 347],
				[214, 347],
				[224, 397],
				[46, 397],
			],
			paletteColor(3),
		);
		pen.save();
		pen.translate(131, 229);
		front();
		pen.restore();
		label("1/32", 33, 13, blue);
		label(fr ? "MOTEUR ROTATIF" : "ROTARY ENGINE", 198, 13, sand);
		label("WANKEL", 135, 388, paletteColor(7));
		const dx = 229,
			dy = 438;
		disc(dx, dy, 33, paletteColor(8));
		disc(dx, dy, 32, black);
		for (let i = 0; i <= 30; i++) {
			const a = (0.77 + (1.46 * i) / 30) * Math.PI;
			const len = i % 3 ? 27 : 24;
			line(
				dx + len * Math.cos(a),
				dy + len * Math.sin(a),
				dx + 30 * Math.cos(a),
				dy + 30 * Math.sin(a),
				i >= 24 ? paletteColor(20) : white,
			);
		}
		text("1000", dx, 445, white);
		text("RPM", dx, 455, paletteColor(7));
		const a = 0.916 * Math.PI;
		line(dx, dy, dx + 24 * Math.cos(a), dy + 24 * Math.sin(a), paletteColor(20));
		disc(dx, dy, 2, paletteColor(20));
		text("2 ROTORS", 50, 428, paletteColor(7));
		text(fr ? "33,3 COMB./S" : "33.3 FIRES/S", 66, 443, amber);
	}
	backdrop();
	const restore = savePlate(pen);
	function savePlate(ctx: typeof pen) {
		if ("drawCanvas" in ctx) {
			const data = ctx.getImageData(0, 0, W, H);
			return () => ctx.putImageData(data, 0, 0);
		}
		const data = ctx.getImageData(0, 0, W, H);
		return () => ctx.putImageData(data, 0, 0);
	}
	function rotorParts(sections: Array<ReturnType<typeof chamber>>, all: boolean, t: number) {
		const angle = elementAt(sections, 0).angle,
			[x, y] = centre(angle);
		for (const [j, part] of sections.entries()) {
			const show = all || !j;
			const { phase, stage, outline, inner, outer } = part;
			shape(
				outline,
				show
					? elementAt([paletteColor(4), paletteColor(5), paletteColor(19), paletteColor(4)], stage)
					: paletteColor(3),
			);
			const v = (phase * 4) % 1;
			const amount = stage === 0 ? v : stage === 3 ? 1 - v : 1;
			pen.save();
			path(pen, outline, "#00000000");
			pen.clip();
			for (let i = 0; i < Math.floor(amount * 44) + 4; i++) {
				const b =
					1 + Math.round(clamp(0.08 + 0.84 * noise(36 + i) + 0.048 * Math.sin(i + t * 2)) * 46);
				const m = 0.5 + 0.4 * Math.sin(i * 18 + t * 2.7 + phase * 6);
				const a = elementAt(inner, b)[0] * m + elementAt(outer, b)[0] * (1 - m),
					e = elementAt(inner, b)[1] * m + elementAt(outer, b)[1] * (1 - m);
				const k = 2 + Math.floor(noise(i + 1) * 4);
				p(a - k / 2 - 1, e - k / 2 - 1, k + 2, k + 2, show ? black : paletteColor(2));
				p(
					a - k / 2,
					e - k / 2,
					k,
					k,
					show
						? stage === 2
							? elementAt([paletteColor(20), paletteColor(21), paletteColor(22)], i % 3)
							: elementAt([paletteColor(9), elementAt(tints, stage), white], i % 3)
						: paletteColor(5),
				);
			}
			pen.restore();
		}
		const rotor = sections.flatMap((m) => m.inner);
		shape(rotor, paletteColor(5));
		const inset = (pts: Array<Point>, k: number): Array<Point> =>
			pts.map(([u, v]) => [x + (u - x) * k, y + (v - y) * k]);
		shape(inset(rotor, 0.96), paletteColor(7), paletteColor(8));
		shape(inset(rotor, 0.88), "#a1a1b6", paletteColor(6));
		const marks = [paletteColor(24), paletteColor(25), paletteColor(23)];
		for (const [i, s] of sections.entries()) {
			const a = s.angle,
				marker = elementAt(marks, i),
				dot: [number, number] = [x + 52 * Math.cos(a), y + 52 * Math.sin(a)];
			const edge = inset(s.inner, 0.975);
			for (let j = 1; j < edge.length; j++) {
				line(
					elementAt(edge, j - 1)[0],
					elementAt(edge, j - 1)[1],
					elementAt(edge, j)[0],
					elementAt(edge, j)[1],
					all || i === 0 ? marker : paletteColor(5),
				);
			}
			disc(...dot, 5, all || i === 0 ? marker : paletteColor(5));
			disc(...elementAt(s.inner, 0), 2, black);
			if (all || i === 0) {
				const k = 24,
					[u, v] = elementAt(s.outer, k),
					[a1, b1] = elementAt(s.inner, k);
				const tx = (u + a1) / 2,
					ty = (v + b1) / 2;
				if (all) {
					p(tx - 6, ty - 6, 13, 13, black);
					p(tx - 5, ty - 5, 11, 11, marker);
					text(String(i + 1), tx, ty - 4, black);
				}
			}
		}
		toothRing(x, y, 44, 36, angle, paletteColor(5), paletteColor(5));
		disc(x, y, 40, paletteColor(6));
		disc(x, y, 38, paletteColor(5));
		toothRing(0, 0, 29, 24, 0, paletteColor(7), paletteColor(4));
		disc(0, 0, 23, paletteColor(6));
		disc(0, 0, 13, paletteColor(4));
		path(
			pen,
			[
				[0, 0],
				[x, y],
			],
			paletteColor(2),
			4,
		);
		disc(0, 0, 3, paletteColor(2));
		disc(x, y, 2, paletteColor(3));
		if (sections.some((o, i) => (all || !i) && Math.abs(o.phase - 0.5) < 0.027)) {
			for (const sign of [-1, 1]) {
				const ray = [
					[93, 16 * sign],
					[85, 14 * sign],
					[87, 9 * sign],
					[78, 6 * sign],
					[81, 3 * sign],
					[77, 0],
				];
				path(pen, ray, amber, 3);
				path(pen, ray, white, 1.3);
			}
		}
	}
	return function (time: number) {
		restore();
		const cycle = (time * 1000) / (3 * 60 * 32);
		const sections = [0, 1, 2].map((n) => chamber(cycle, n));
		const all = cycle >= 1,
			stage = elementAt(sections, 0).stage;
		pen.save();
		pen.translate(131, 229);
		for (const s of [-1, 1]) {
			if (!all && (s < 0 ? stage !== 0 : stage !== 3)) {
				continue;
			}
			for (let j = 0; j < 9; j++) {
				const k = fraction(noise(j + 1) + (s < 0 ? time : -time) * 0.73);
				const x = -137 + k * 47 + Math.cos(j * 2.5) * 4,
					y = s * (133 - k * 73) + Math.sin(j) * 4;
				p(x - 1, y - 1, 5, 5, black);
				p(x, y, 3, 3, s < 0 ? white : paletteColor(7));
			}
		}
		rotorParts(sections, all, time);
		pen.restore();
		const lines = elementAt(copy, all ? 4 : stage);
		p(30, 40, 210, 35, black);
		p(31, 41, 208, 33, paletteColor(7));
		p(32, 42, 206, 31, black);
		text(lines[0], 135, 47, white);
		text(lines[1], 135, 60, amber);
		if (all) {
			label(fr ? "ADM." : "IN", 32, 148, blue);
			label("COMPR.", 228, 148, paletteColor(23));
			label(fr ? "ÉCHAP." : "OUT", 38, 302, paletteColor(8));
			label(fr ? "DÉTENTE" : "POWER", 228, 302, amber);
		} else {
			const [u, v] = elementAt(elementAt(sections, 0).outer, 24);
			const tx = 131 + u * 0.88,
				ty = 229 + v * 0.88;
			const side = stage === 0 || stage === 3 ? -1 : 1;
			const py = stage < 2 ? 126 : 311,
				px = 135 + side * 71;
			const a = px - side * 13,
				b = py + (stage < 2 ? 16 : 0);
			path(
				pen,
				[
					[a, b],
					[tx, ty],
				],
				black,
				3,
			);
			line(a, b, tx, ty, elementAt(tints, stage));
			disc(tx, ty, 3, black);
			disc(tx, ty, 2, elementAt(tints, stage));
			label(elementAt(names, stage), px, py, elementAt(tints, stage));
		}
		return paper;
	};
}
