import { expect, it } from "vitest";
import { projectPhotos, readProject } from "./project.mjs";
import { parseEdit, readEdit } from "./edit.mjs";
const project = {
	brief: "The tide",
	aspect: "9:16",
	look: "auto",
	seconds: 4,
	sound: true,
	uhd: false,
	photoCount: 2,
	photos: ["a.jpg", "b.jpg"],
	reference: null,
};

it("accepts saved settings and ignores embedded recipes and URLs", () => {
	expect(readProject({ ...project, recipe: { shots: [] }, url: "https://example.test/" })).toEqual(
		project,
	);
	const reference = {
		aspect: "16:9",
		duration: 4,
		cuts: [2],
		motion: 0.2,
		palette: ["#030303", "#ffffff", "#fea551"],
		transition: "slide",
	};
	expect(readProject({ ...project, reference })).toMatchObject({ reference, aspect: "9:16" });
	const manualSettings = { aspect: "1:1", seconds: 7 };
	expect(readProject({ ...project, reference, manualSettings }).manualSettings).toEqual(
		manualSettings,
	);
	for (const invalid of [{ aspect: ["1:1"] }, { seconds: 0 }, { seconds: "7" }]) {
		expect(() =>
			readProject({ ...project, reference, manualSettings: { ...manualSettings, ...invalid } }),
		).toThrow();
	}
	expect(() => parseEdit({ ...reference, aspect: ["16:9"] })).toThrow();
});
it("reopens detected cuts with a half-second final shot, including older rounded projects", () => {
	const samples = Array.from({ length: 13 }, (_, index) => {
		const shade = index < 10 ? 0 : 255;
		return { at: index / 6, data: new Uint8Array([shade, shade, shade, 255]) };
	});
	const reference = readEdit(samples, 65 / 30, 1280, 720);
	expect(reference.cuts).toEqual([10 / 6]);
	const serialized = JSON.stringify({ ...project, reference });
	const saved = JSON.parse(serialized);
	expect(readProject(saved).reference).toEqual(reference);
	saved.reference.cuts = [1.66667];
	expect(readProject(saved).reference.cuts).toEqual([1.66667]);
	saved.reference.cuts = [1.67];
	expect(() => readProject(saved)).toThrow();
});
it("rejects malformed or incomplete projects before replacing an edit", () => {
	for (const invalid of [
		{ brief: "x".repeat(2000) },
		{ photoCount: 3 },
		{ photos: [{}, null] },
		{ aspect: "bad" },
		{ aspect: ["9:16"] },
		{ seconds: 0 },
		{ reference: {} },
		{ uhd: 0 },
		{ sound: null },
	]) {
		expect(() => readProject({ ...project, ...invalid })).toThrow();
	}
});
it("restores presentation order without reusing a file twice", () => {
	const photos = [{ name: "b.jpg" }, { name: "a.jpg" }];
	expect(projectPhotos(project.photos, photos)).toEqual([photos[1], photos[0]]);
	expect(() => projectPhotos(["a.jpg", "a.jpg"], photos)).toThrow(/Missing/);
});
