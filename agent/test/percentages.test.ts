import { expect, it } from "vitest";
import { compose, frameCount, plan } from "../domain/composition.ts";
import { preview } from "../engine/picture.ts";
import sample from "../../examples/percentages.json" with { type: "json" };

function comparison(overrides = {}) {
	const recipe = structuredClone(sample);
	Object.assign(recipe.shots[0].percentages, overrides);
	return recipe;
}

it("validates ordered changes, bounds, the end card and the frame format", () => {
	const valid = compose(sample);
	expect(frameCount(valid)).toBe(sample.fps * sample.shots[0].seconds);
	const start = { at: 0, label: "Start", value: 0 };
	const end = { at: 1, label: "End", value: 100 };
	expect(() => compose(comparison({ entries: [start, end] }))).not.toThrow();
	for (const entries of [
		[start],
		[end, start],
		[start, { ...end, at: 0.8 }],
		[start, { ...end, at: 8 }],
		[start, { ...end, value: 101 }],
		[start, { ...end, value: -1 }],
	]) {
		expect(() => compose(comparison({ entries }))).toThrow();
	}
	expect(() => compose({ ...sample, width: 720 })).toThrow(/9:16/);
	const mixed = comparison();
	Object.assign(mixed.shots[0], { scene: "metro" });
	expect(() => compose(mixed)).toThrow(/9:16/);
});

it.each(["chart", "counter"])(
	"renders %s deterministically across out-of-order frame requests",
	(layout) => {
		const movie = compose(comparison({ layout }));
		const frames = [0, 59, 60, 61, 239, 240, 278, 299];
		const results = frames.map((frame) => preview(movie, frame).data);
		expect(results[0]).not.toBe(results.at(-1));
		expect(results[1]).not.toBe(results[3]);
		for (const index of [6, 3, 7, 0, 2, 1, 4, 5]) {
			expect(preview(movie, frames[index]).data === results[index]).toBe(true);
		}
	},
);

it("keys encoded pixels by data and presentation", async () => {
	const movie = compose(sample);
	const original = await plan(movie, () => false);
	const cached = (key: string) => original.parts.some((part) => part.key === key);
	expect((await plan(movie, cached)).missing).toHaveLength(0);
	const updated = comparison();
	updated.shots[0].percentages.entries[0].value = 28;
	for (const recipe of [updated, comparison({ layout: "counter" })]) {
		expect((await plan(compose(recipe), cached)).missing.length).toBeGreaterThan(0);
	}
});
