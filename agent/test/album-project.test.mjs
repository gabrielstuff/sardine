import { expect, it, vi } from "vitest";
import { draftFilm, fps } from "../../lab/domain/studio.mjs";
import { compose, hash, movieId } from "../domain/composition.mjs";
import { fileKey, itemKey, newItemId, snapshot } from "../domain/library.mjs";
import { createCanvas } from "../engine/canvas.mjs";
import { agentLibrary, projectFromAlbum } from "../library-agent.mjs";

function album(photoIds, options = {}) {
	return compose({
		...draftFilm({ brief: "Ocean\nTokyo", seconds: 6, photoCount: photoIds.length, ...options }),
		photoIds,
	});
}

function savedProject(project, photos) {
	const id = newItemId();
	const entry = snapshot(id, { project, name: "Test", days: 1, video: true });
	const bucket = { get: (key) => key === itemKey(id) && { json: () => entry } };
	const files = new Map(photos.map((bytes, i) => [fileKey(id, String(i)), bytes]));
	const store = {
		read: vi.fn((key) => files.get(key)),
		has: (key) => files.has(key),
		put: vi.fn((key, value) => files.set(key, value)),
	};
	return { id, library: agentLibrary(bucket, store), store };
}

it("keeps per-shot palettes, manual duration and the movie ID across repeated imports", async () => {
	const first = createCanvas(2, 3).encodeSync("png");
	const second = createCanvas(3, 2).encodeSync("png");
	const photos = [first, second, first];
	const movie = album(await Promise.all(photos.map(hash)), { aspect: "16:9", uhd: true });
	expect(movie.shots[0].studio.palette).not.toEqual(movie.shots[1].studio.palette);
	const project = projectFromAlbum(movie);
	expect(project.reference).toBeNull();
	expect(new Set(project.photos).size).toBe(photos.length);
	expect(draftFilm(project).shots).toEqual(movie.shots);
	const { id, library } = savedProject(project, photos);
	const original = await movieId(movie);
	expect((await library.import(id)).id).toBe(original);
	expect((await library.import(id)).id).toBe(original);
});

it("recovers reference timing and muted audio when a normal draft differs", async () => {
	const photos = [createCanvas(4, 5).encodeSync("png")];
	const reference = {
		aspect: "9:16",
		duration: 6,
		cuts: [1.24, 4.1],
		motion: 0.8,
		transition: "fade",
		palette: ["#220011", "#ffeecc", "#ff8080"],
	};
	const movie = album(await Promise.all(photos.map(hash)), { reference });
	movie.music = 0;
	const project = projectFromAlbum(movie);
	expect(project.reference.cuts).toEqual(reference.cuts.map((at) => Math.round(at * fps) / fps));
	expect(project.sound).toBe(false);
	expect(draftFilm(project).shots).toEqual(movie.shots);
	const { id, library } = savedProject(project, photos);
	expect((await library.import(id)).id).toBe(await movieId(movie));
});

it("refuses custom edits that Studio would lose", () => {
	const movie = album(["a".repeat(64), "b".repeat(64)]);
	expect(() => projectFromAlbum({ ...movie, music: 0.1 })).toThrow(/cannot preserve/);
	const edited = structuredClone(movie);
	edited.shots[1].studio.palette[0] = "#000000";
	expect(() => projectFromAlbum(edited)).toThrow(/cannot preserve/);
	edited.shots[1] = { ...movie.shots[1], note: 50 };
	expect(() => projectFromAlbum(edited)).toThrow(/cannot preserve/);
});

it("rejects unsupported captions before copying photos to the persistent cache", async () => {
	const project = projectFromAlbum(album(["a".repeat(64)]));
	// Studio accepts joined emoji. Agent captions cannot contain zero-width joiners.
	project.brief = "Flight 👩\u200d🚀";
	const { library, id, store } = savedProject(project, []);
	await expect(library.import(id)).rejects.toThrow();
	expect(store.read).not.toHaveBeenCalled();
	expect(store.put).not.toHaveBeenCalled();
});
