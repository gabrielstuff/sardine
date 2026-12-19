import {
	sampleRate,
	seconds,
	sectionCount,
	sectionSeconds,
	authoredSectionSeconds,
} from "./render-settings.mjs";

const { sin, round, min } = Math;
const tau = 2 * Math.PI;
export function midiFrequency(midi) {
	return 440 * 2 ** ((midi - 69) / 12);
}
export function arpeggio({ rootMidi, stride, offbeatDrum = false }) {
	return (note, section) => {
		const root = rootMidi + [0, 5, -2, 0][section];
		const scale = [0, 3, 7, 10, 12, 15, 19];
		for (let beat = 0; beat < 6; beat++) {
			const start = beat * 0.5;
			if (beat % 2 === 0) {
				note(start, root - 12, 0.26, 0.95, 2.7);
			}
			note(start, 31, 0.32, 0.22, 14, true);
			const midi = root + scale[(beat * stride + section) % scale.length];
			note(start + 0.125, midi, 0.16, 0.53, 5);
			note(start + 0.25, midi + 12, 0.075, 0.33, 9);
			if (offbeatDrum) {
				note(start + 0.375, 20, 0.17, 0.1, 18, true);
			}
		}
	};
}

export function score(film) {
	const data = new Float32Array(sampleRate * seconds);
	function note(at, midi, level, length, fall, drum = false) {
		const frequency = midiFrequency(midi);
		const start = round(at * sampleRate),
			sampleCount = min(data.length - start, round(length * sampleRate));
		for (let i = 0; i < sampleCount; i++) {
			const elapsed = i / sampleRate;
			const phase = tau * (frequency * elapsed + (drum ? 3 * (1 - Math.exp(-45 * elapsed)) : 0));
			data[start + i] +=
				level *
				sin(phase) *
				min(1, elapsed * 120, (sampleCount - i) / 800) *
				Math.exp(-elapsed * fall);
		}
	}
	const stretch = sectionSeconds / authoredSectionSeconds;
	for (let section = 0; section < sectionCount; section++) {
		film.music(
			(at, midi, level, length, ...envelope) =>
				note(section * sectionSeconds + at * stretch, midi, level, length * stretch, ...envelope),
			section,
		);
	}
	return data;
}
