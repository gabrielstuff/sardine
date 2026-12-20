import { elementAt } from "../../lab/domain/sequence.ts";
import { expect, it } from "vitest";
import { compose, sampleRate } from "../domain/composition.ts";
import { engineState, rotary } from "../domain/rotary.ts";
import { chamber } from "../engine/rotary/geometry.ts";
import { preview } from "../engine/picture.ts";
import { audioTrack } from "../engine/render.ts";
import example from "../../examples/rotary.json" with { type: "json" };

const engine = rotary.parse(example.shots[0].rotary);
function revise(changes: object) {
	return compose({
		...example,
		shots: [{ ...example.shots[0], rotary: { ...engine, ...changes } }],
	});
}

it("integrates slow motion and linear ramps without resetting shaft position", () => {
	expect(engineState(engine, 1.5).cycle).toBeCloseTo(0.25);
	expect(engineState(engine, 6)).toMatchObject({ cycle: 1, turns: 3, slowdown: 1 });
	expect(engineState(engine, 6.25).turns).toBeCloseTo(8);
	const mid = engineState(engine, 7.375);
	expect(mid.rpm).toBe(5100);
	expect(mid.turns).toBeCloseTo(8 + (1.125 * 3150) / 60);
	const end = engineState(engine, 8.5);
	expect(end.turns).toBeCloseTo(8 + (2.25 * 5100) / 60);
	expect(end.combustionsPerSecond).toBe(300);
	expect(engineState({ ...engine, rotors: 1 }, 8.5).combustionsPerSecond).toBe(150);
	expect(
		engineState({ ...engine, speed: [{ at: 0, rpm: 1000, slowdown: 32 }] }, 1).combustionsPerSecond,
	).toBeCloseTo(33.3333);
});

function distance([x, y]: [number, number], [u, v]: [number, number]) {
	return Math.hypot(x - u, y - v);
}

it("keeps all three seals on the housing and joins neighboring faces", () => {
	let error = 0;
	for (let i = 0; i < 100; i++) {
		const faces = [0, 1, 2].map((n) => chamber(i / 100, n));
		for (const [j, { inner, outer }] of faces.entries()) {
			error = Math.max(
				error,
				distance(inner[0], outer[0]),
				distance(elementAt(inner, -1), elementAt(outer, -1)),
				distance(elementAt(inner, -1), faces[(j + 1) % 3].inner[0]),
			);
		}
	}
	expect(error).toBeLessThan(1e-9);
});

function area(phase: number) {
	const { outline } = chamber(phase, 0);
	return (
		Math.abs(
			outline.reduce((sum, [x, y], i) => {
				const [u, v] = outline[(i + 1) % outline.length];
				return sum + x * v - y * u;
			}, 0),
		) / 2
	);
}

it("expands during intake and power, contracts during compression and exhaust", () => {
	for (let i = 0; i < 80; i++) {
		const change = area((i + 1) / 80) - area(i / 80);
		expect(Math.sign(change)).toBe(i % 40 < 20 ? 1 : -1);
	}
});

it("validates the portrait format, rotor count and both timelines", () => {
	const { cues, speed } = engine;
	expect(() => compose({ ...example, width: 1280, height: 720 })).toThrow(/9:16/);
	expect(() => revise({ cues: [{ ...cues[0], view: "pair" }], rotors: 1 })).toThrow(/two rotors/);
	expect(() => revise({ cues: [cues[1]] })).toThrow(/zero/);
	expect(() => revise({ cues: [cues[0], { ...cues[1], at: 9 }] })).toThrow(/within/);
	expect(() => revise({ speed: [speed[0], speed[0]] })).toThrow(/increase/);
	expect(() => revise({ speed: [speed[0], speed[3]] })).toThrow(/slowdown/);
	expect(() => revise({ speed: [{ ...speed[0], slowdown: 0 }] })).toThrow();
});

it("repeats the same view after seeking across a change in speed", () => {
	const images = new Set();
	for (const style of ["pixel", "studio"]) {
		const movie = revise({ style });
		const first = preview(movie, 36).data;
		images.add(first);
		expect(preview(movie, 260).data === first).toBe(false);
		expect(preview(movie, 36).data === first).toBe(true);
	}
	expect(images.size).toBe(2);
});

it("synchronizes the first chamber pulse and respects the audio gain", () => {
	const movie = compose(example);
	const track = audioTrack(movie);
	expect(track.equals(audioTrack(movie))).toBe(true);
	const [first, last] = engine.cues;
	const headingAtIgnition = revise({
		cues: [first, { ...first, at: 3, heading: ["Ignition"] }, last],
	});
	expect(track.equals(audioTrack(headingAtIgnition))).toBe(true);
	const signal = new Float32Array(track.buffer, track.byteOffset, track.length / 4);
	const peak = (t: number) => Math.max(...signal.subarray(t * sampleRate, (t + 0.02) * sampleRate));
	expect(peak(2.9)).toBeLessThan(0.05);
	expect(peak(3)).toBeGreaterThan(0.1);
	expect(audioTrack({ ...movie, music: 0 }).equals(Buffer.alloc(track.length))).toBe(true);
});
