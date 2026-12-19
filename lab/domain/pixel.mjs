import { studio } from "./studio.mjs";
const { colors: palette, sampleMatrix: bayer } = studio;
export const matrix = bayer;
let cached;
export function pixelTable() {
	if (cached) {
		return cached;
	}
	const colors = palette.map((x) => Number.parseInt(x.slice(1), 16));
	const lookup = new Uint8Array(512 * 512 * 4),
		indexMap = new Uint32Array(lookup.buffer);
	for (let i = 0; i < indexMap.length; i++) {
		const r = ((i & 63) << 2) + 2,
			g = (((i >> 6) & 63) << 2) + 2,
			b = ((i >> 12) << 2) + 2;
		let best = 1e9,
			ink = 0;
		for (const p of colors) {
			const dr = r - (p >> 16),
				dg = g - ((p >> 8) & 255),
				db = b - (p & 255),
				d = 2 * dr * dr + 3 * dg * dg + 2 * db * db;
			if (d < best) {
				best = d;
				ink = p;
			}
		}
		lookup[4 * i] = ink >> 16;
		lookup[4 * i + 1] = ink >> 8;
		lookup[4 * i + 2] = ink;
		lookup[4 * i + 3] = 255;
	}
	cached = { lookup, indexMap };
	return cached;
}
const index6 = (v) => (v < 0 ? 0 : v > 255 ? 63 : v >> 2);
export function gradeCPU(bytes, write, W, H, grain = true) {
	const { indexMap } = pixelTable();
	for (let y = 0, i = 0; y < H; y++) {
		const row = (y & 3) * 4;
		for (let x = 0; x < W; x++, i++) {
			const shift = grain ? bayer[row + (x & 3)] : 0,
				p = i * 4;
			const code =
				index6(bytes[p] + shift) +
				(index6(bytes[p + 1] + shift) << 6) +
				(index6(bytes[p + 2] + shift) << 12);
			write[i] = indexMap[code];
		}
	}
}
