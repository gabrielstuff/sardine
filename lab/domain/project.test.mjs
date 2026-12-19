import { expect, it } from "vitest";
import { projectPhotos, readProject } from "./project.mjs";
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
});
it("rejects malformed or incomplete projects before replacing an edit", () => {
	for (const invalid of [
		{ brief: "x".repeat(2000) },
		{ photoCount: 3 },
		{ photos: [{}, null] },
		{ aspect: "bad" },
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
