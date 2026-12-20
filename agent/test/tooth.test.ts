import { expect, it } from "vitest";
import { compose, plan } from "../domain/composition.ts";
import { preview } from "../engine/picture.ts";
import { pose } from "../engine/tooth/motion.ts";
import example from "../../examples/tooth.json" with { type: "json" };
import grid from "../../examples/grid.json" with { type: "json" };

function single(changes: object) {
	return { ...example, shots: [{ ...example.shots[0], ...changes }] };
}

it("reserves the 9:16 shot for one illustration", () => {
	expect(() => compose(example)).not.toThrow();
	expect(() => compose({ ...example, width: 1280, height: 720 })).toThrow(/9:16/);
	expect(() => compose(single({ caption: "Caption" }))).toThrow(/9:16/);
	expect(() => compose(single({ percentages: grid.shots[0].percentages }))).toThrow(/9:16/);
	const { tooth } = example.shots[0];
	for (const change of [
		{ stage: "unknown" },
		{ style: "unknown" },
		{ cues: [{ at: 0, heading: ["Root"], target: "unknown" }] },
	]) {
		expect(() => compose(single({ tooth: { ...tooth, ...change } }))).toThrow();
	}
});

const labels = (...times: Array<number>) =>
	compose(
		single({
			seconds: 2,
			tooth: {
				style: "atlas",
				stage: "resorption",
				cues: times.map((at) => ({ at, heading: ["Root"] })),
			},
		}),
	);

it("reserves half a second for every cue, including the final one", () => {
	expect(() => labels(0, 0.5, 1, 1.5)).not.toThrow();
	expect(() => labels(0, 0.49)).toThrow(/half a second/);
	expect(() => labels(0.8, 0.3)).toThrow(/half a second/);
	expect(() => labels(1.51)).toThrow(/half a second/);
});

it("aligns the teeth at cuts and leaves forceps out of natural shedding", () => {
	const start = pose("resorption", false, 0, 3);
	const end = pose("resorption", false, 3, 3);
	expect(start.root).toBe(pose("intro", false, 2, 2).root);
	expect(end.root).toBeLessThan(start.root);
	expect(end.root).toBe(pose("loose", false, 0, 2).root);
	expect(pose("shedding", false, 1, 2).tool).toBe(0);
	expect(pose("shedding", true, 1, 2).tool).toBe(1);
	expect(pose("healing", false, 2, 2).adultTop).toBe(pose("eruption", false, 0, 2).adultTop);
	const erupted = pose("eruption", false, 2, 2).adultTop;
	expect(erupted).toBeLessThan(end.adultTop);
	expect(erupted).toBe(pose("smile", false, 0, 2).adultTop);
});

it.each(["pixel", "atlas"])("supports out-of-order %s previews for all stages", (style) => {
	const stages = ["extraction", "rewind", ...example.shots.map((shot) => shot.tooth.stage)];
	const movie = compose({
		...example,
		shots: stages.map((stage) => ({ id: stage, seconds: 2, tooth: { style, stage } })),
	});
	const frames = stages.map((_, i) => (2 * i + 1) * movie.fps);
	const images = frames.map((frame) => preview(movie, frame).data);
	expect(new Set(images).size).toBe(stages.length);
	for (let i = frames.length - 1; i >= 0; i--) {
		expect(preview(movie, frames[i]).data === images[i]).toBe(true);
	}
});

it("reuses unaffected shots when a label changes", async () => {
	const original = compose(example);
	const changed = structuredClone(example);
	changed.shots[1].tooth.cues[0].heading = ["A shorter root"];
	const updated = compose(changed);
	const { parts } = await plan(original, () => false);
	const keys = new Set(parts.map((part) => part.key));
	const { missing } = await plan(updated, (key) => keys.has(key));
	expect([...new Set(missing.map((part) => part.shotId))]).toEqual(["resorption"]);
	expect(preview(original, 75).data === preview(updated, 75).data).toBe(false);
});
