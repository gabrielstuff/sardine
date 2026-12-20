import { elementAt } from "../../lab/domain/sequence.ts";
import { expect, it } from "vitest";
import { compose } from "../domain/composition.ts";
import { preview } from "../engine/picture.ts";
import sample from "../../examples/ranking.json" with { type: "json" };
import comparison from "../../examples/percentages.json" with { type: "json" };

function countdown(overrides = {}, extra = {}) {
	const recipe = structuredClone(sample);
	Object.assign(recipe.shots[0].ranking, overrides);
	Object.assign(recipe.shots[0], extra);
	return recipe;
}

it("checks the time of every reveal and the end card", () => {
	const entries = [
		{ at: 0.6, label: "A" },
		{ at: 1.1, label: "B" },
		{ at: 1.6, label: "C" },
	];
	const { endCard } = sample.shots[0].ranking;
	const movie = countdown({ entries, endCard: undefined }, { seconds: 2.1 });
	expect(() => compose(movie)).not.toThrow();
	expect(() =>
		compose(
			countdown({ entries: Array.from({ length: 8 }, (_, at) => ({ at, label: String(at) })) }),
		),
	).not.toThrow();
	for (const overrides of [
		{ entries: entries.slice(1) },
		{
			entries: Array.from({ length: 9 }, (_, at) => ({ at, label: String(at) })),
			endCard: undefined,
		},
		{ entries: entries.toReversed() },
		{ entries: [entries[0], { at: 1.09, label: "B" }, entries[2]] },
		{ entries, endCard: { ...endCard, at: 2 } },
		{ entries, endCard: { ...endCard, at: 9.51 } },
		{ source: " " },
		{ endCard: { ...endCard, footer: "Footer" } },
		{ endCard: { ...endCard, heading: ["Too", "long"] } },
	]) {
		expect(() => compose(countdown(overrides))).toThrow();
	}
});

it("rejects mixed layouts and landscape shots", () => {
	for (const extra of [
		{ scene: "metro" },
		{ caption: "Caption" },
		{ title: "Title" },
		{ percentages: comparison.shots[0].percentages },
	]) {
		expect(() => compose(countdown({}, extra))).toThrow();
	}
	expect(() => compose({ ...sample, width: 1920, height: 1080 })).toThrow(/9:16/);
});

it.each(["podium", "list"])(
	"keeps the %s winner hidden until the reveal, even after seeking",
	(layout) => {
		const original = compose(countdown({ layout }));
		const updated = countdown({ layout });
		elementAt(updated.shots[0].ranking.entries, -1).label = "Red + Blue";
		const changed = compose(updated);
		const before = 6 * sample.fps - 1;
		const after = before + 14;
		const winner = preview(original, after).data;
		expect(winner !== preview(changed, after).data).toBe(true);
		expect(preview(original, before).data === preview(changed, before).data).toBe(true);
		expect(preview(original, 270).data === preview(changed, 270).data).toBe(layout === "list");
		expect(preview(original, after).data === winner).toBe(true);
	},
);
