import { expect, it, vi } from "vitest";
import settings from "../../sardine.config.json" with { type: "json" };
import { draftFilm } from "../../lab/domain/studio.ts";
import { compose, hash } from "../domain/composition.ts";
import { photoInputs, photoPath, savePhoto, validatePhoto } from "../domain/photos.ts";
import { createCanvas } from "../engine/canvas.ts";
import { loadPhotos, readVisualRequest } from "../engine/photos.ts";
import { preview } from "../engine/picture.ts";

const canvas = createCanvas(8, 10);
const png = Buffer.from(canvas.encodeSync("png"));
const jpeg = Buffer.from(canvas.encodeSync("jpeg"));
const webp = Buffer.from(canvas.encodeSync("webp", 80));
const lossless = Buffer.from(canvas.encodeSync("webp", 100));

function payload(input: unknown, ...photos: Array<Buffer<ArrayBuffer>>) {
	const parts = [Buffer.from(JSON.stringify(input) + "\n")];
	for (const bytes of photos) {
		const length = Buffer.alloc(4);
		length.writeUInt32BE(bytes.length);
		parts.push(length, bytes);
	}
	return Buffer.concat(parts);
}

it.each([
	["png", png],
	["jpeg", jpeg],
	["webp", webp],
	["webp", lossless],
])("stores and decodes %s by content ID", async (type, bytes) => {
	const put = vi.fn();
	const id = await hash(bytes);
	const photo = await savePhoto({ put }, bytes);
	expect(photo).toEqual({ id, bytes: bytes.length, mimeType: "image/" + type });
	expect(put).toHaveBeenCalledWith("photos/" + id, bytes);
	const read = vi.fn(async () => new Uint8Array(bytes));
	const photos = await loadPhotos({ movie: { photoIds: [id, id] } }, read);
	expect(read).toHaveBeenCalledExactlyOnceWith(id);
	expect(photos.get(id)).toMatchObject({ width: 8, height: 10 });
	expect(() => validatePhoto(bytes.subarray(0, -1))).toThrow();
});

it("rejects foreign IDs, paths and URLs before reading", async () => {
	const read = vi.fn();
	for (const id of ["../private", "A".repeat(64), "https://example.invalid/photo.png"]) {
		expect(() => photoPath(id)).toThrow();
		await expect(loadPhotos({ movie: { photoIds: [id] } }, read)).rejects.toThrow();
	}
	expect(read).not.toHaveBeenCalled();
	const input = { movie: { photoIds: [await hash(png)] } };
	await expect(
		loadPhotos(input, vi.fn().mockReturnValue("https://example.invalid/photo.png")),
	).rejects.toThrow(/bytes/);
	await expect(loadPhotos(input, () => jpeg)).rejects.toThrow(/ID/);
});

it("bounds file size and image dimensions before storage", async () => {
	const put = vi.fn();
	const edge = settings.studio.maxPhotoEdge;
	const wide = createCanvas(edge + 1, 2);
	const tall = createCanvas(2, edge + 1);
	expect(validatePhoto(createCanvas(edge, 1).encodeSync("png"))).toBe("image/png");
	for (const bytes of [
		Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"),
		Buffer.alloc(settings.library.maxPhotoBytes + 1),
		wide.encodeSync("png"),
		tall.encodeSync("jpeg"),
		wide.encodeSync("webp", 85),
		tall.encodeSync("webp", 100),
	]) {
		await expect(savePhoto({ put }, new Uint8Array(bytes))).rejects.toThrow();
	}
	expect(put).not.toHaveBeenCalled();
});

it("decodes one binary photo per visible ID, in first-use order", async () => {
	const a = await hash(png);
	const b = await hash(jpeg);
	const movie = { title: "L’été\nà la mer", photoIds: [a, a] };
	const other = { photoIds: [b, a] };
	const request = await readVisualRequest(payload({ movie, other }, png, jpeg));
	expect(request.movie).toEqual(movie);
	expect([...request.photos.keys()]).toEqual([a, b]);
	const part = { visual: { photoIds: [null, b, null, b] } };
	const chunk = await readVisualRequest(payload({ part }, jpeg));
	expect([...chunk.photos.keys()]).toEqual([b]);
	expect((await readVisualRequest(payload({ movie: {} }))).photos.size).toBe(0);
});

it("loads and renders only the photos visible at the requested frame", async () => {
	const photoIds = await Promise.all([png, jpeg, webp].map(hash));
	const movie = compose({ ...draftFilm({ photoCount: 3, seconds: 3 }), photoIds });
	const [a, b, c] = photoIds;
	const read = vi.fn(async () => png);
	const first = await loadPhotos({ movie, frame: 0 }, read);
	expect(read).toHaveBeenCalledExactlyOnceWith(a);
	expect(preview(movie, 0, first).mimeType).toBe("image/jpeg");
	expect(photoInputs({ movie, frame: movie.fps - 1 })).toEqual([a]);
	const frame = movie.fps;
	const { photos } = await readVisualRequest(payload({ movie, frame }, jpeg, webp));
	expect([...photos.keys()]).toEqual([b, c]);
	expect(preview(movie, frame, photos).frame).toBe(frame);
	expect(photoInputs({ movie })).toEqual(photoIds);
	expect(() => photoInputs({ movie, frame: 3 * movie.fps })).toThrow(/timeline/);
});

it("limits comparisons to two full albums", () => {
	const many = Array.from({ length: settings.studio.maxPhotos * 2 }, (_, index) =>
		index.toString(16).padStart(64, "0"),
	);
	const movie = { photoIds: many.slice(0, settings.studio.maxPhotos) };
	const other = { photoIds: many.slice(settings.studio.maxPhotos) };
	expect(photoInputs({ movie, other })).toEqual(many);
	other.photoIds.push("f".repeat(64));
	expect(() => photoInputs({ movie, other })).toThrow(/Too many/);
});

it("rejects missing headers, damaged photo lengths and extra data", async () => {
	const input = { movie: { photoIds: [await hash(png)] } };
	const ok = payload(input, png);
	for (const bad of [
		Buffer.from("{}"),
		payload(input),
		payload(input, Buffer.alloc(0)),
		ok.subarray(0, -1),
		Buffer.concat([ok, Buffer.of(0)]),
		payload({}, png),
	]) {
		await expect(readVisualRequest(bad)).rejects.toThrow();
	}
});
