import assert from "node:assert/strict";
import { expect, it } from "vitest";
import { draftFilm, fps, pixelGrid, studio } from "../../lab/domain/studio.ts";
import { studioPainter } from "../../lab/domain/studio-painter.ts";
import { gradeCPU } from "../../lab/domain/pixel.ts";
import { compose, inspect, plan, segments, visiblePhotoIds } from "../domain/composition.ts";
import { createCanvas, loadImage } from "../engine/canvas.ts";
import { drawFrame, preview, storyboard } from "../engine/picture.ts";
import { encodeChunk } from "../engine/render.ts";

const [red, green, blue, replacement] = ["a", "b", "c", "d"].map((digit) => digit.repeat(64));
const album = {
	...draftFilm({ photoCount: 3, aspect: "16:9", seconds: 3 }),
	photoIds: [red, green, blue],
};

async function solid(color: string) {
	const canvas = createCanvas(12, 12);
	const ctx = canvas.getContext("2d");
	ctx.fillStyle = color;
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	return loadImage(canvas.toBuffer("image/png"));
}

async function sample({ data }: { data: string }) {
	const img = await loadImage(Buffer.from(data, "base64"));
	const ctx = createCanvas(100, 100).getContext("2d");
	ctx.drawImage(img, 0, 0, 100, 100);
	return (x: number, y: number) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
}

it("keeps the album order and rejects invalid or unreachable photo slots", () => {
	expect(compose(album).photoIds).toEqual([red, green, blue]);
	for (const photoIds of [[], ["bad"], Array(studio.maxPhotos + 1).fill(red)]) {
		expect(() => compose({ ...album, photoIds })).toThrow();
	}
	expect(() => compose({ ...album, shots: album.shots.slice(0, 2) })).toThrow(/per photo/);
	const other = { id: "other", title: "Not a Studio shot", seconds: 1 };
	expect(() => compose({ ...album, shots: [...album.shots, other] })).toThrow(/Studio shots/);
	const movie = compose(draftFilm({ brief: "Sunset" }));
	expect(visiblePhotoIds(movie, movie.shots[0])).toBeUndefined();
	expect(segments(movie)[0].visual).not.toHaveProperty("photoIds");
});

it("invalidates only the chunks showing a replaced photo, including wraparound", async () => {
	const original = await plan(compose(album), () => false);
	expect(original.parts.map((part) => part.visual.photoIds)).toEqual([
		[red, null, null],
		[null, green, blue],
		[red, null, blue],
	]);
	const keys = new Set(original.parts.map((part) => part.key));
	const changed = compose({ ...album, photoIds: [replacement, green, blue] });
	const work = await plan(changed, (key) => keys.has(key));
	expect(work.missing.map((part) => part.shotId)).toEqual(["scene-1", "scene-3"]);
	expect(work.reused).toBe(1);
});

it("keeps repeated IDs in separate slots and excludes adjacent photos outside collage mode", () => {
	const movie = compose({
		...draftFilm({ photoCount: 3, seconds: 3, look: "pixel" }),
		photoIds: [red, green, red],
	});
	expect(segments(movie).map((part) => part.visual.photoIds)).toEqual([
		[red, null, null],
		[null, green, null],
		[null, null, red],
	]);
});

it("renders native decoded photos in full, print and split views with only visible slots loaded", async () => {
	const movie = compose(album);
	const photos = new Map([
		[red, await solid("#ff0000")],
		[green, await solid("#00ff00")],
		[blue, await solid("#0000ff")],
	]);
	const firstPhoto = photos.get(red);
	assert.ok(firstPhoto);
	const first = await sample(preview(movie, 15, new Map([[red, firstPhoto]])));
	expect(first(50, 50)[0]).toBeGreaterThan(240);
	const prints = await sample(preview(movie, fps + 15, photos));
	expect(prints(30, 45)[1]).toBeGreaterThan(240);
	expect(prints(70, 45)[2]).toBeGreaterThan(240);
	const split = await sample(preview(movie, 2 * fps + 15, photos));
	expect(split(25, 50)[2]).toBeGreaterThan(240);
	expect(split(75, 50)[0]).toBeGreaterThan(240);

	const other = compose({ ...album, photoIds: [blue, green, red] });
	const comparison = await sample(storyboard(movie, other, photos));
	expect(comparison(25, 10)[0]).toBeGreaterThan(240);
	expect(comparison(75, 10)[2]).toBeGreaterThan(240);
});

it("rejects missing photos instead of rendering a template", async () => {
	const movie = compose(album);
	expect(() => preview(movie, 0)).toThrow(/Missing photo/);
	await expect(encodeChunk({ ...movie, part: segments(movie)[0] })).rejects.toThrow(
		/Missing photo/,
	);
});

it("grades pixel photos on the same grid as Studio even for a rotary brief", async () => {
	const movie = compose({
		...draftFilm({ brief: "Wankel", photoCount: 1, seconds: 1, look: "pixel" }),
		photoIds: [red],
	});
	const shot = movie.shots[0];
	assert.ok(shot.studio);
	shot.studio.palette.fill("#000000");
	expect(inspect(movie).issues).toEqual([]);
	const images = [await solid("#c87858")];
	const output = createCanvas(960, 540);
	drawFrame(output, shot, 15, fps, fps, images);
	const grid = pixelGrid(output.width, output.height);
	const raster = createCanvas(grid.width, grid.height);
	studioPainter(createCanvas)(raster, { studio: shot.studio }, 15, fps, fps, images);
	const data = raster.getContext("2d").getImageData(0, 0, grid.width, grid.height);
	gradeCPU(data.data, new Uint32Array(data.data.buffer), grid.width, grid.height);
	raster.getContext("2d").putImageData(data, 0, 0);
	const expected = createCanvas(output.width, output.height);
	const ctx = expected.getContext("2d");
	ctx.imageSmoothingEnabled = false;
	ctx.drawImage(raster, 0, 0, expected.width, expected.height);
	expect(output.data().equals(expected.data())).toBe(true);
});
