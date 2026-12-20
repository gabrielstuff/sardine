import assert from "node:assert/strict";
import { studioPainter } from "../../lab/domain/studio-painter.ts";
import { createCanvas } from "../engine/canvas.ts";
import { expect, it } from "vitest";
import { compose, frameCount, inspect, sampleRate } from "../domain/composition.ts";
import { preview } from "../engine/picture.ts";
import { audioTrack } from "../engine/render.ts";
import {
	draftFilm,
	fps,
	frameAt,
	pixelGrid,
	rotaryCaptionFraction,
	rotaryPlateSize,
	studio,
} from "../../lab/domain/studio.ts";
import { hasPixelGrid, mediaURL, parseEdit, readEdit } from "../../lab/domain/edit.ts";
import { gradeCPU } from "../../lab/domain/pixel.ts";

it.each(Object.entries(studio.formats))(
	"keeps the %s aspect and whole pixels at both sizes",
	(aspect, [w, h]) => {
		for (const factor of [1, 2]) {
			const film = compose(draftFilm({ brief: "Wankel\nCompression", aspect, uhd: factor === 2 }));
			expect([film.width, film.height]).toEqual([w * factor, h * factor]);
			const grid = pixelGrid(film.width, film.height, film.shots[0].studio);
			expect(grid.scale).toBeGreaterThan(1);
			expect([grid.width, grid.height].every(Number.isInteger)).toBe(true);
			expect(grid.width).toBeGreaterThanOrEqual(rotaryPlateSize.width);
			expect(grid.height * (1 - rotaryCaptionFraction)).toBeGreaterThanOrEqual(
				rotaryPlateSize.height,
			);
		}
	},
);
it("uses the original grid for other subjects and full-screen portrait cutaways", () => {
	const sea = draftFilm({ brief: "Ocean", look: "pixel" });
	expect(pixelGrid(1920, 1080, sea.shots[0].studio)).toEqual({ width: 480, height: 270, scale: 4 });
	const rotary = draftFilm({ brief: "Wankel" });
	expect(pixelGrid(1080, 1920, rotary.shots[0].studio)).toEqual({
		width: 270,
		height: 480,
		scale: 4,
	});
});
it("maps detected cuts to exact frame positions and preserves duration", () => {
	const samples = Array.from({ length: 24 }, (_, i) => ({
		at: i / 6,
		data: new Uint8Array([
			...(i < 6 ? [240, 48, 38] : i < 15 ? [29, 171, 119] : [40, 50, 180]),
			255,
		]),
	}));
	const reference = parseEdit(readEdit(samples, 4, 1920, 1080));
	expect(reference).toMatchObject({ cuts: [1, 2.5], transition: "cut", aspect: "16:9" });
	const movie = compose(
		draftFilm({ brief: "La mer. La montagne. La ville.", aspect: reference.aspect, reference }),
	);
	expect(frameCount(movie)).toBe(fps * 4);
	expect(frameAt(movie, 29).shot.id).toBe("scene-1");
	expect(frameAt(movie, 30).index).toBe(0);
	expect(frameAt(movie, 75).shot.studio).toMatchObject({
		topic: "city",
		palette: reference.palette,
		startFrame: 75,
	});
	expect(() => frameAt(movie, 120)).toThrow();
	expect(audioTrack(movie).length).toBe(4 * sampleRate * 4);
	expect(preview(movie, 20).data).not.toEqual(preview(movie, 77).data);
	for (const invalid of [
		{ cuts: [2, 1] },
		{ cuts: [0.2] },
		{ cuts: [3.8] },
		{ motion: 3 },
		{ aspect: "1:2" },
		{ palette: ["#FFF"] },
	]) {
		expect(() => parseEdit({ ...reference, ...invalid })).toThrow();
	}
	expect(() => draftFilm({ reference, photoCount: 4 })).toThrow(/More photos/);
});
it("does not discard photos or captions to fit a short edit", () => {
	expect(() => draftFilm({ photoCount: 3, seconds: 1 })).toThrow(/at least/);
	expect(() => draftFilm({ brief: "one\ntwo\nthree", seconds: 1 })).toThrow(/lines/);
	expect(draftFilm({ photoCount: 6 }).shots).toHaveLength(6);
	expect(() => draftFilm({})).toThrow();
});
it("illustrates a French sentence and reveals arbitrary words", () => {
	const sea = draftFilm({ brief: "Crée une vidéo sur la mer" });
	expect(sea.shots[0].studio).toMatchObject({ language: "fr", text: "la mer", topic: "sea" });
	expect(sea.shots[1].studio.text).not.toBe("la mer");
	expect(sea.shots.every((shot) => shot.studio.topic === "sea")).toBe(true);
	expect(draftFilm({ brief: "Time to go home" }).shots.map((s) => s.studio.text)).toEqual([
		"Time",
		"Time to",
		"Time to go",
		"Time to go home",
	]);
});
it("keeps explicit captions in order without looping the script", () => {
	const brief = "First\nLast";
	const film = draftFilm({ brief, seconds: 12 });
	expect(film.shots.map((shot) => [shot.studio.text, shot.seconds])).toEqual([
		["First", 6],
		["Last", 6],
	]);
	const extraCut = draftFilm({ brief, reference: { duration: 12, cuts: [2, 5] } });
	expect(extraCut.shots.map((shot) => shot.studio.text)).toEqual(["First", "Last", "Last"]);
});
it("keeps the rotary cutaway continuous after edits and draws scripted captions", () => {
	const draft = draftFilm({ brief: "Wankel", seconds: 12 });
	const original = compose(draft);
	draft.shots[0].seconds = 4;
	draft.shots.splice(1, 1);
	const edited = compose(draft);
	expect(edited.shots[1].studio).toMatchObject({ startFrame: 120, order: 1, count: 3 });
	expect(draft.shots[1].studio.startFrame).toBe(180);
	expect(preview(edited, 120).data).toEqual(preview(original, 120).data);

	const scripted = compose(draftFilm({ brief: "Wankel\nPhase two", seconds: 4 }));
	const before = preview(scripted, 90);
	assert.ok(scripted.shots[1].studio);
	scripted.shots[1].studio.text = "Compression";
	expect(preview(scripted, 90).data).not.toEqual(before.data);
});
it("checks reading pace and repairs the Studio palette without mutating the draft", () => {
	const movie = compose(draftFilm({ brief: "One two three four five", seconds: 1 }));
	assert.ok(movie.shots[0].studio);
	const black: [string, string, string] = ["#000000", "#000000", "#000000"];
	movie.shots[0].studio.palette = [...black];
	const result = inspect(movie, true);
	expect(result.issues.map((issue) => issue.code)).toEqual(["contrast", "contrast", "pace"]);
	expect(movie.shots[0].studio.palette).toEqual(black);
	const repaired = compose(result.movie);
	expect(inspect(repaired).issues.map((issue) => issue.code)).toEqual(["pace"]);
	expect(preview(repaired, 20).data).not.toEqual(preview(movie, 20).data);
});
it("paints transparent photos independently of previous frames", () => {
	const paint = studioPainter(createCanvas);
	const shot = draftFilm({ photoCount: 1 }).shots[0];
	const canvas = createCanvas(32, 48);
	const transparent = createCanvas(8, 8);
	const ctx = canvas.getContext("2d");
	paint(canvas, shot, 1, 90, fps, [transparent]);
	const clean = ctx.getImageData(0, 0, 1, 1).data;
	expect(clean[3]).toBe(255);
	ctx.fillStyle = "#ff0000";
	ctx.fillRect(0, 0, 32, 48);
	paint(canvas, shot, 1, 90, fps, [transparent]);
	expect(ctx.getImageData(0, 0, 1, 1).data).toEqual(clean);
});
it("allows only HTTPS or local video links without credentials", () => {
	for (const source of [
		"http://example.org/",
		"file:///test",
		"https://a:b@example.org",
		"data:text/html,test",
		"example.org",
	]) {
		expect(() => mediaURL(source)).toThrow();
	}
	expect(mediaURL("https://example.org/film.mp4").pathname).toBe("/film.mp4");
});
it("uses the same limited palette even at colour boundaries", () => {
	const bytes = new Uint8ClampedArray([0, 0, 0, 0, 255, 255, 255, 0, 255, 120, 88, 0]);
	gradeCPU(bytes, new Uint32Array(bytes.buffer), 3, 1);
	for (let i = 0; i < bytes.length; i += 4) {
		expect(studio.colors).toContain("#" + Buffer.from(bytes.slice(i, i + 3)).toString("hex"));
		expect(bytes[i + 3]).toBe(255);
	}
});

function frame(shade: (x: number, y: number) => number) {
	const data = new Uint8ClampedArray(128 * 128 * 4);
	for (let i = 0; i < 128 * 128; i++) {
		const v = shade(i % 128, Math.floor(i / 128));
		data.set([v, v, v, 255], i * 4);
	}
	return { data, width: 128, height: 128 };
}
it("recognises regular square pixels and rejects flat or smooth images", () => {
	expect(hasPixelGrid(frame((x, y) => (((x >> 2) + (y >> 2)) % 2) * 200))).toBe(true);
	expect(hasPixelGrid(frame((x, y) => x + y))).toBe(false);
	expect(hasPixelGrid(frame(() => 100))).toBe(false);
});
function detect(a: [number, number], b: [number, number], c: [number, number]) {
	const frames = [a, a, a, b, c, c, c, c, c, c, c, c].map(([l, r], i) => ({
		width: 2,
		at: i / 6,
		data: new Uint8Array([l, l, l, 255, r, r, r, 255]),
	}));
	return readEdit(frames, 2, 100, 100);
}
it("distinguishes fades, wipes and low contrast cuts", () => {
	expect(detect([50, 240], [0, 0], [90, 200]).transition).toBe("fade");
	expect(detect([40, 40], [200, 200], [60, 200]).transition).toBe("slide");
	expect(detect([40, 40], [58, 58], [58, 58])).toMatchObject({ cuts: [0.5], transition: "cut" });
});

it("keeps the caption area clear of prints and shadows across all formats", () => {
	const photo = createCanvas(8, 8);
	photo.getContext("2d").fillRect(0, 0, 8, 8);
	const paint = studioPainter(createCanvas);
	const film = draftFilm({ photoCount: 6 });
	for (const [aspect, [width, height]] of Object.entries(studio.formats)) {
		const canvas = createCanvas(width / 2, height / 2);
		for (const index of [0, 5, 12, 59]) {
			paint(canvas, film.shots[1], index, 60, fps, [photo, photo]);
			const start = Math.floor(canvas.height * 0.82);
			const { data } = canvas
				.getContext("2d")
				.getImageData(0, start, canvas.width, canvas.height - start);
			// Cream paper and grain are lighter than the shadow.
			expect(
				data.some((value, channel) => channel % 4 === 0 && value < 220),
				aspect + " frame " + index,
			).toBe(false);
		}
	}
});
