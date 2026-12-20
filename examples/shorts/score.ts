import { midiFrequency } from "../../lab/domain/music.ts";
import { seededRandom, tau } from "../../lab/domain/drawing.ts";
import { sampleRate } from "../../lab/domain/studio.ts";
export function score() {
	const mix = new Float64Array(18 * sampleRate);
	function tone(at: number, midi: number, level: number, decay: number, sweep = 0) {
		const start = Math.round(at * sampleRate),
			size = Math.min(mix.length - start, Math.round(6 * sampleRate * decay));
		const freq = midiFrequency(midi);
		for (let i = 0; i < size; i++) {
			const t = i / sampleRate,
				phase = tau * (freq * t + sweep * (1 - Math.exp(-43 * t)));
			const wave = Math.sin(phase) + 0.12 * Math.sin(phase * 2);
			mix[start + i] += level * Math.min(t * 220, 1) * Math.exp(-t / decay) * wave;
		}
	}
	const chords = [
		[38, 57, 62, 65, 72],
		[34, 57, 62, 65, 69],
		[41, 57, 60, 65, 67],
		[36, 55, 60, 64, 67],
		[38, 57, 62, 65, 72],
		[31, 55, 58, 62, 69],
		[33, 55, 61, 64, 69],
		[34, 53, 57, 62, 65],
		[38, 57, 62, 65, 72],
	];
	for (const [bar, chord] of chords.entries()) {
		const start = bar * 2;
		for (const offset of [0, 0.75, 1.5]) {
			tone(start + offset, chord[0], 0.25, 0.25);
		}
		for (const [i, midi] of chord.slice(1).entries()) {
			tone(start + i * 0.02, midi, 0.062, 0.52);
		}
		for (const [i, note] of [3, 4, 2, 1].entries()) {
			const beat = start + i * 0.5;
			tone(beat, 33, 0.26, 0.085, 3.8);
			tone(beat + 0.25, chord[note] + 12, 0.084, 0.085);
			const pos = Math.round((beat + 0.25) * sampleRate);
			for (let j = 0; j < 2400; j++) {
				const noise =
					Math.sqrt(-2 * Math.log(1 - seededRandom(pos + j + 42))) *
					Math.cos(tau * seededRandom(pos + j + 4000));
				mix[pos + j] += 0.026 * noise * Math.exp(-j / 580);
			}
		}
	}
	for (const [i, note] of [62, 65, 67, 69, 72, 74, 77, 79, 81, 84].entries()) {
		tone(4 + i * 0.084, note, 0.082, 0.063);
	}
	for (const start of [0, 10, 12, 14]) {
		tone(start + 0.18, 81, 0.085, 0.068);
		tone(start + 0.3, 86, 0.087, 0.13);
	}
	const pcm = Buffer.alloc(mix.length * 2);
	for (const [i, value] of mix.entries()) {
		const fade = Math.min(1, (mix.length - i - 1) / 23_999);
		pcm.writeInt16LE(Math.trunc(Math.tanh(value * fade * 1.45) * 32_000), i * 2);
	}
	return pcm;
}
