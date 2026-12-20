import { memoryStore } from "./store.ts";
import type { Job, Backend } from "../backend.ts";
import { describe, expect, it } from "vitest";
import {
	assetId,
	compose,
	frameCount,
	inspect,
	limits,
	movieId,
	plan,
	sampleRate,
	timeline,
} from "../domain/composition.ts";
import { dispatchBudget, estimate } from "../domain/cost.ts";
import { readVoice } from "../domain/voice.ts";
import { audioTrack } from "../engine/render.ts";
import { preview, storyboard } from "../engine/picture.ts";
import { publicStatus, runJob, saveMovie, startJob } from "../jobs.ts";
import { selectCloud } from "../commands.ts";
import { cloudConnection } from "../client.ts";

const shot = { id: "wave", title: "A pulse", seconds: 6 };
const recipe = { title: "Demo", shots: [shot] };
const layer = {
	type: "text",
	text: "A",
	color: "#FFFFFF",
	x: 0.2,
	y: 0.5,
	width: 0.3,
	height: 0.1,
	start: 3,
	end: 5,
};
const emptyCache = () => false;
const reverseKeys = (value: object) => Object.fromEntries(Object.entries(value).reverse());
describe("composition", () => {
	it("normalizes defaults and preserves immutable recipe identity", async () => {
		const movie = compose(recipe);
		expect(await movieId(movie)).toEqual(await movieId(compose(movie)));
		expect(recipe).not.toHaveProperty("width");
	});
	it("preserves movie and chunk IDs across JSON key order and explicit defaults", async () => {
		const first = compose(recipe);
		const second = compose(reverseKeys({ ...first, shots: first.shots.map(reverseKeys) }));
		expect(await movieId(first)).toBe(await movieId(second));
		expect(await plan(first, emptyCache)).toEqual(await plan(second, emptyCache));
	});
	it("rejects unsafe IDs, invalid timings and incompatible properties", () => {
		expect(assetId.safeParse("../other").success).toBe(false);
		for (const shots of [
			[shot, shot],
			[{ ...shot, seconds: 0.001 }],
			[{ ...shot, scene: "metro" }],
			[{ ...shot, layers: [{ ...layer, end: 7 }] }],
			[{ ...shot, source: "https://other.invalid" }],
		]) {
			expect(() => compose({ ...recipe, shots })).toThrow();
		}
		expect(() => compose({ ...recipe, width: 1919 })).toThrow();
		expect(() => compose({ ...recipe, fps: 29 })).toThrow();
		expect(() => compose({ ...recipe, width: 3840, height: 2160 })).not.toThrow();
		expect(() => compose({ ...recipe, width: 3840, height: 2402 })).toThrow();
	});
	it("rounds shots independently and aligns sound to whole frames", () => {
		const movie = compose({
			title: "Audio",
			fps: 24,
			shots: [
				{ ...shot, seconds: 1.04 },
				{ ...shot, id: "next", seconds: 0.51 },
			],
		});
		expect(timeline(movie)[1].start).toBe(25);
		expect(frameCount(movie)).toBe(37);
		expect(audioTrack(movie).length).toBe(((37 * sampleRate) / 24) * 4);
		expect(() => readVoice(new Uint8Array(24))).toThrow();
		expect(() => audioTrack(movie, new Uint8Array(sampleRate * 4))).toThrow();
	});
	it("repairs contrast and bounds without changing input", () => {
		const movie = compose({
			...recipe,
			shots: [{ ...shot, ink: "#091E2C", layers: [{ ...layer, x: 0, toY: 1 }] }],
		});
		const result = inspect(movie, true);
		expect(result.issues.filter((issue) => issue.fixed)).toHaveLength(3);
		expect(inspect(result.movie).issues).toHaveLength(0);
		expect(movie.shots[0].layers?.[0].x).toBe(0);
	});
	it("compares added and deleted shots and detects blank frames", () => {
		const movie = compose({ ...recipe, shots: [{ ...shot, seconds: 0.05, transition: "fade" }] });
		const changed = compose({ ...recipe, shots: [{ ...shot, id: "new" }] });
		expect(storyboard(movie, changed).samples.map((sample) => sample.shot)).toEqual([
			"wave",
			"new",
		]);
		expect(storyboard(movie).issues.some((issue) => issue.code === "blank")).toBe(true);
		expect(() => preview(movie, frameCount(movie))).toThrow();
	});
});
const layeredMovie = (text: string, id: string, note: number) =>
	compose({
		title: text,
		music: note / 100,
		shots: [{ ...shot, id, note, layers: [{ ...layer, text }] }],
	});
describe("reuse and scheduling", () => {
	it("isolates layer time ranges across project, audio and shot ID changes", async () => {
		const first = await plan(layeredMovie("A", "one", 45), emptyCache);
		const hit = (key: string) => first.parts.some((part) => part.key === key);
		const changedVoice = await plan(layeredMovie("A", "two", 55), hit);
		expect(changedVoice.missing).toHaveLength(0);
		const changedText = await plan(layeredMovie("B", "three", 60), hit);
		expect(changedText.missing.map((part) => part.from)).toEqual([limits.chunkSeconds * 30]);
		expect(
			(await plan({ ...layeredMovie("A", "four", 45), width: 540 }, hit)).missing,
		).toHaveLength(2);
	});
	it("deduplicates work and schedules heavier shots first without changing playback", async () => {
		const movie = compose({
			...recipe,
			shots: [
				{ ...shot, seconds: 2 },
				{ id: "map", scene: "metro", seconds: 2 },
				{ ...shot, id: "again", seconds: 2 },
			],
		});
		const result = await plan(movie, emptyCache);
		expect(result.parts.map((part) => part.shotId)).toEqual(["wave", "map", "again"]);
		expect(result.missing.map((part) => part.shotId)).toEqual(["map", "again"]);
		expect(result.reused).toBe(1);
		const quote = estimate(movie, result, true);
		expect(estimate(movie, result, false).projectedComputeUsd).toBe(0);
		for (const amount of [
			undefined,
			0,
			Number.NaN,
			quote.projectedComputeUsd / 2,
			limits.maxUsd + 1,
		]) {
			expect(() => dispatchBudget(quote, amount)).toThrow();
		}
		expect(dispatchBudget(quote, 0.01).reservedUsd).toBeLessThanOrEqual(0.01);
	});
	it("preserves completed work if another task fails", async () => {
		const store = memoryStore();
		const { id } = await saveMovie(store, recipe);
		const backend: Backend = {
			async image() {
				throw new Error("Unexpected preview");
			},
			async status() {
				throw new Error("Unexpected poll");
			},
			cloud: false,
			store,
			submit: async (job) => job,
			location: (key: string) => key,
			chunk: async ({ part }) => {
				if (part.from) {
					throw new Error("Stop");
				}
				return new Uint8Array([0]);
			},
			assemble: async () => new Uint8Array([1]),
		};
		let status: Job | undefined;
		const execute = async () =>
			runJob(backend, await startJob(backend, { id, parallelism: 1 }), async (job) => {
				status = job;
			});
		await execute();
		expect(status?.state).toBe("failed");
		expect(status?.completed).toBe(1);
		backend.chunk = async () => new Uint8Array([0]);
		await execute();
		expect(status?.state).toBe("complete");
		expect(status?.quote.reused).toBe(1);
		expect((await startJob(backend, { id })).quote.cached).toBe(true);
		expect(
			publicStatus({ ...(await startJob(backend, { id })), state: "queued", startedAt: 0 }).state,
		).toBe("failed");
	});
	it("keeps local work local and rejects unsafe remote URLs", () => {
		expect(selectCloud({}, true)).toBe(false);
		expect(selectCloud({ cloud: true }, true)).toBe(true);
		expect(() => selectCloud({ "max-usd": "0" }, false)).toThrow(/positive/);
		expect(() => selectCloud({ cloud: true, "max-usd": "invalid" }, true)).toThrow(/positive/);
		expect(() => selectCloud({ local: true }, false)).toThrow();
		expect(() => cloudConnection("http://other.invalid/mcp", "test")).toThrow();
		expect(() => cloudConnection("https://other.invalid/mcp?token=test", "test")).toThrow();
	});
});
