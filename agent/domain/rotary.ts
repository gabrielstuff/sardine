import { z } from "zod";

const at = z.number().nonnegative();
const lines = z
	.array(
		z
			.string()
			.trim()
			.min(1)
			.max(38)
			.regex(/^[^\p{C}]+$/u),
	)
	.min(1)
	.max(2);
export const rotary = z
	.strictObject({
		style: z.enum(["pixel", "studio"]),
		language: z.enum(["fr", "en"]),
		rotors: z.union([z.literal(1), z.literal(2)]),
		startDegrees: z.number().min(0).max(360),
		speed: z
			.array(
				z.strictObject({
					at,
					rpm: z.number().min(0).max(12_000),
					slowdown: z.number().min(1).max(240),
					ramp: z.boolean().optional(),
				}),
			)
			.min(1)
			.max(40),
		cues: z
			.array(
				z.strictObject({
					at,
					view: z.enum(["overview", "cycle", "chambers", "gears", "pair", "rate"]),
					heading: lines,
					detail: lines.optional(),
					zoom: z.number().min(0.72).max(1.6).optional(),
					tilt: z.number().min(0).max(1).optional(),
				}),
			)
			.min(1)
			.max(32),
	})
	.describe(
		"Wankel engine cutaway. Speed keys give shaft rpm and slow motion divisor. Start each timeline at zero. A ramp changes rpm linearly from the preceding key.",
	);

export type Rotary = z.infer<typeof rotary>;
export type EngineState = ReturnType<typeof engineState>;
export function validateRotary(data: Rotary, seconds: number) {
	for (const keys of [data.speed, data.cues]) {
		if (
			keys[0].at !== 0 ||
			keys.some((key, i) => key.at >= seconds || (i > 0 && keys[i - 1].at >= key.at))
		) {
			throw new Error("Rotary keys must start at zero and increase within the shot");
		}
	}
	if (data.speed.some((key, i) => key.ramp && key.slowdown !== data.speed[i - 1]?.slowdown)) {
		throw new Error("Use a constant slowdown during an rpm ramp");
	}
	if (data.rotors !== 2 && data.cues.some((cue) => cue.view === "pair")) {
		throw new Error("The pair view requires two rotors");
	}
}

// Integrate the displayed shaft speed, independent of the order frames are requested.
// A step in slow motion changes the speed without moving the shaft at that instant.
export function shaftState(speed: Rotary["speed"], time: number) {
	let turns = 0;
	for (const [i, key] of speed.entries()) {
		const next = speed[i + 1];
		const duration = next ? next.at - key.at : Infinity;
		const elapsed = Math.min(time - key.at, duration);
		const rpm = next?.ramp ? key.rpm + ((next.rpm - key.rpm) * elapsed) / duration : key.rpm;
		turns += ((rpm + key.rpm) * elapsed) / (120 * key.slowdown);
		if (!next || time < next.at) {
			return { turns, rpm, slowdown: key.slowdown };
		}
	}
	throw new Error("Missing shaft speed");
}
export function engineState(data: Rotary, time: number) {
	const { turns, rpm, slowdown } = shaftState(data.speed, time);
	const cycle = data.startDegrees / 360 + turns / 3;
	return { turns, cycle, rpm, slowdown, combustionsPerSecond: (rpm * data.rotors) / 60 };
}
