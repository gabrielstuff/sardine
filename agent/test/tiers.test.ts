import { expect, it } from "vitest";
import { compose } from "../domain/composition.ts";
import { drawFrame, preview } from "../engine/picture.ts";
import { createCanvas } from "../engine/canvas.ts";
import duels from "../../examples/tiers.json" with { type: "json" };
import poll from "../../examples/grid.json" with { type: "json" };

function frame(movie: ReturnType<typeof compose>, seconds: number) {
	return preview(movie, Math.round(seconds * movie.fps)).data;
}

function edit<S extends object>(
	sample: { shots: Array<S> },
	modify: (shot: S & { percentages?: object }) => void,
) {
	const copy = structuredClone(sample);
	modify(copy.shots[0]);
	return compose(copy);
}

it("validates the deck, row capacity and landing times", () => {
	expect(() => compose(duels)).not.toThrow();
	for (const modify of [
		(data) => data.entries.pop(),
		(data) => (data.entries[0].tier = 4),
		(data) => (data.entries[1].tier = 3),
		(data) => Reflect.deleteProperty(data.entries[1], "value"),
		(data) => (data.roundStarts[0] = 3),
		(data) => (data.roundStarts[1] = 5),
		(data) => (data.entries[0].at = 4.5),
		(data) => (data.result.at = 9.6),
		(data) => (data.endCard.at = 10.4),
		(data) => (data.endCard.at = 14),
		(data) => {
			data.roundStarts = [0, 3.8, 7.6];
			data.entries = Array.from({ length: 6 }, (_, i) => ({
				label: "Item " + i,
				at: 1.55 + i * 1.9,
				tier: 1,
				value: i,
			}));
			data.result.at = 11.4;
			Reflect.deleteProperty(data, "endCard");
		},
	] satisfies Array<(data: (typeof duels.shots)[number]["tiers"]) => void>) {
		expect(() => edit(duels, (shot) => modify(shot.tiers))).toThrow();
	}
	expect(() => edit(duels, (shot) => (shot.percentages = poll.shots[0].percentages))).toThrow(
		/9:16/,
	);
	expect(() => compose({ ...duels, width: 1920, height: 1080 })).toThrow(/9:16/);
});

it("uses the last landing for the winner, independent of deck order", () => {
	const original = compose(duels);
	const reordered = edit(duels, (shot) => shot.tiers.entries.reverse());
	const changed = edit(duels, (shot) => (shot.tiers.entries[1].value = 51));
	expect(frame(original, 0) === frame(reordered, 0)).toBe(false);
	expect(frame(original, 11) === frame(reordered, 11)).toBe(true);
	expect(frame(original, 11) === frame(changed, 11)).toBe(false);
	expect(frame(original, 9) === frame(changed, 9)).toBe(true);
	expect(frame(original, 14) === frame(changed, 14)).toBe(true);
});

it("requires a complete distribution and reserves time for a question", () => {
	for (const modify of [
		(data) => (data.entries[0].value = 11),
		(data) => (data.entries[0].value = 12.5),
		(data) => (data.entries[0].at = 0),
		(data) => Reflect.deleteProperty(data, "question"),
		(data) => (data.entries[1].at = 1.6),
		(data) => (data.endCard.at = 6.6),
		(data) => data.heading.push("Extra"),
	] satisfies Array<(data: (typeof poll.shots)[number]["percentages"]) => void>) {
		expect(() => edit(poll, (shot) => modify(shot.percentages))).toThrow();
	}
	expect(() =>
		edit(poll, (shot) => {
			Reflect.deleteProperty(shot.percentages, "question");
			shot.percentages.entries[0].at = 0;
		}),
	).not.toThrow();
});

it("lights exactly the supplied shares in the opening question and each reveal", () => {
	const movie = compose(poll);
	const canvas = createCanvas(720, 1280);
	const ctx = canvas.getContext("2d");
	function filled(seconds: number) {
		drawFrame(canvas, movie.shots[0], Math.round(seconds * movie.fps), 10 * movie.fps, movie.fps);
		const marks = [];
		for (let i = 0; i < 100; i++) {
			const [r, g, b] = ctx.getImageData(
				83 + (i % 10) * 26,
				335 + Math.floor(i / 10) * 25,
				1,
				1,
			).data;
			if (Math.max(r, g, b) > 150) {
				marks.push(i);
			}
		}
		return marks;
	}
	expect(filled(9)).toHaveLength(100);
	expect(filled(0.4)).toEqual(Array.from({ length: 46 }, (_, i) => 54 + i));
	expect(filled(4)).toHaveLength(29);
	expect(filled(2.4)).toHaveLength(12);
	expect(filled(5.5)).toHaveLength(54);
});

it.each([duels, poll])(
	"renders $title deterministically across out-of-order frame requests",
	(sample) => {
		const movie = compose(sample);
		const frames = [0, 99, 160, 197, 225, 279];
		const images = frames.map((i) => preview(movie, i).data);
		for (const index of [4, 1, 3, 5, 0, 2]) {
			expect(preview(movie, frames[index]).data === images[index]).toBe(true);
		}
	},
);
