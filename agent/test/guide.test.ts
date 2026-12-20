import { elementAt } from "../../lab/domain/sequence.ts";
type GuideShot = (typeof sample.shots)[number];
import { expect, it } from "vitest";
import { compose, plan } from "../domain/composition.ts";
import { preview } from "../engine/picture.ts";
import sample from "../../examples/guide.json" with { type: "json" };

function revise(
	index: number,
	change: (
		page: GuideShot["guide"],
		shot: GuideShot & { caption?: string; tooth?: object },
	) => void,
) {
	const copy = structuredClone(sample);
	change(copy.shots[index].guide, copy.shots[index]);
	return compose(copy);
}

it("reserves each guide page for a single portrait layout", () => {
	expect(() => compose(sample)).not.toThrow();
	expect(() => compose({ ...sample, width: 1280, height: 720 })).toThrow(/9:16/);
	expect(() =>
		revise(0, (_, shot) => {
			shot.caption = "Caption";
		}),
	).toThrow(/9:16/);
	expect(() =>
		revise(0, (_, shot) => {
			shot.tooth = { style: "atlas", stage: "smile" };
		}),
	).toThrow(/9:16/);
	expect(() =>
		revise(0, (page) => {
			page.icon = "missing";
		}),
	).toThrow();
	expect(() => revise(1, (page) => page.entries?.pop())).toThrow();
	expect(() =>
		revise(2, (page) => {
			elementAt(page.entries ?? [], 0).label = "LONG";
		}),
	).toThrow();
});

it("checks markers and independent entry and caption timing", () => {
	expect(() =>
		revise(1, (page) => {
			page.marker = "two lines";
		}),
	).toThrow(/marker/);
	expect(() =>
		revise(1, (page) => {
			elementAt(page.captions ?? [], 0).marker = "hidden";
		}),
	).toThrow(/marker/);
	expect(() =>
		revise(1, (page) => {
			elementAt(page.entries ?? [], 1).at = 0.49;
		}),
	).toThrow(/half/);
	expect(() =>
		revise(1, (page) => {
			elementAt(page.captions ?? [], 1).at = 3.51;
		}),
	).toThrow(/half/);
	expect(() =>
		revise(1, (page) => {
			elementAt(page.captions ?? [], 1).at = 3.5;
		}),
	).not.toThrow();
});

it("shows caption edits only after the cue and reuses other pages", async () => {
	const movie = compose(sample);
	const edit = revise(1, (page) => {
		elementAt(page.captions ?? [], 1).lines = ["Another second opinion?"];
	});
	expect(preview(movie, 112).data === preview(edit, 112).data).toBe(true);
	expect(preview(movie, 113).data === preview(edit, 113).data).toBe(false);
	const { parts } = await plan(movie, () => false);
	const original = new Set(parts.map((part) => part.key));
	const { missing } = await plan(edit, (key) => original.has(key));
	expect([...new Set(missing.map((part) => part.shotId))]).toEqual(["columns"]);
});

it("reproduces all six moving illustrations after seeking", () => {
	const images = new Set();
	for (const icon of ["clock", "book", "ruler", "compass", "case", "calendar"]) {
		const movie = revise(0, (page) => {
			page.icon = icon;
		});
		const first = preview(movie, 7).data;
		expect(preview(movie, 46).data === first).toBe(false);
		expect(preview(movie, 7).data === first).toBe(true);
		images.add(first);
	}
	expect(images.size).toBe(6);
});
