import type { Rotary } from "../../domain/rotary.ts";
import { engineState } from "../../domain/rotary.ts";
import { clamp, tau } from "../../../lab/domain/drawing.ts";

// A damped resonator colours each pressure pulse without needing an engine recording.
function resonator(rate: number, hz: number, decay: number) {
	const r = Math.exp(-1 / (rate * decay));
	const a = 2 * r * Math.cos((tau * hz) / rate);
	let current = 0,
		previous = 0;
	return (x: number) => {
		const value = a * current - r * r * previous + x;
		previous = current;
		current = value;
		return value * Math.sin((tau * hz) / rate);
	};
}

export function rotaryAudio(samples: Float32Array, rate: number, engine: Rotary, gain: number) {
	if (!gain) {
		return;
	}
	const low = resonator(rate, 108, 0.014);
	const mid = resonator(rate, 315, 0.0035);
	const pipe = resonator(rate, 722, 0.0018);
	const rasp = resonator(rate, 1650, 0.0013);
	let seed = 1979;
	function random() {
		seed = (seed * 16_807) % 2_147_483_647;
		return seed / 1_073_741_824 - 1;
	}
	let previousCycle,
		age = 1,
		burn = 0,
		hiss = 0,
		pitch = 0;
	let cue = 0;
	for (let i = 0; i < samples.length; i++) {
		const t = i / rate;
		while (engine.cues[cue + 1]?.at <= t) {
			cue++;
		}
		const state = engineState(engine, t);
		const focus = engine.cues[cue].view === "cycle";
		// Chamber one fires halfway through its rotor turn. Successive faces fire
		// one shaft revolution apart, with the second rotor half a turn later.
		const pulses = focus ? 1 : 3 * engine.rotors;
		const fire = Math.floor((state.cycle - 0.5) * pulses);
		const frequency = state.combustionsPerSecond / state.slowdown;
		// Compare both samples with the same chamber selection, even at a cut.
		const impulse =
			previousCycle !== undefined && fire !== Math.floor((previousCycle - 0.5) * pulses);
		if (impulse) {
			age = 0;
			burn = (0.92 + 0.08 * random()) * (fire % 2 === 0 ? 1 : 0.86);
		}
		previousCycle = state.cycle;
		const moving = clamp(state.rpm / 280);
		const load = clamp(state.rpm / 9000);
		const slow = clamp((12 - frequency) / 10);
		const input = impulse ? burn : 0;
		const noise = random();
		hiss += 0.12 * (noise - hiss);
		const colour =
			0.15 * low(input) + 0.145 * mid(input) + 0.081 * pipe(input) + 0.042 * rasp(input);
		const explosion =
			burn *
			(0.49 * Math.sin(tau * (68 * age + 0.98 * (1 - Math.exp(-50 * age)))) +
				1.15 * hiss +
				0.1 * noise) *
			Math.exp(-age * 15);
		const crackle = (0.12 * noise + 0.28 * hiss) * burn * Math.exp(-age * 270);
		pitch += (tau * frequency) / rate;
		const vibration =
			(0.055 * Math.sin(pitch) +
				0.027 * Math.sin(2 * pitch + 0.2) +
				0.018 * Math.sin(pitch * 3.5)) *
			(1 - slow);
		const air = (0.011 + 0.14 * load) * hiss + 0.005 * noise;
		const signal = colour * (1 - 0.38 * load) + slow * explosion + crackle + vibration + air;
		const fade = Math.min(1, i / (0.025 * rate), (samples.length - i) / (0.12 * rate));
		samples[i] = gain * fade * moving * Math.tanh(signal * 1.52);
		age += 1 / rate;
	}
}
