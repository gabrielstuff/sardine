import settings from "../sardine.config.json" with { type: "json" };
// An original nine-second jingle. Mono 48 kHz PCM, little-endian WAV.
export function score() {
	const rate = settings.media.audioSampleRate;
	const frames = rate * 9;
	const wav = Buffer.alloc(44 + frames * 2);
	wav.write("RIFF");
	wav.writeUInt32LE(wav.length - 8, 4);
	wav.write("WAVEfmt ", 8);
	wav.writeUInt32LE(16, 16);
	wav.writeUInt16LE(1, 20);
	wav.writeUInt16LE(1, 22);
	wav.writeUInt32LE(rate, 24);
	wav.writeUInt32LE(rate * 2, 28);
	wav.writeUInt16LE(2, 32);
	wav.writeUInt16LE(16, 34);
	wav.write("data", 36);
	wav.writeUInt32LE(frames * 2, 40);
	const mix = new Float32Array(frames);
	function note(start: number, midi: number, gain: number, decay: number) {
		const omega = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12);
		const first = Math.round(start * rate);
		for (let i = first; i < Math.min(frames, first + rate * 3); i++) {
			const t = (i - first) / rate;
			const envelope = Math.min(1, t / 0.012) * Math.exp(-t / decay);
			mix[i] += gain * envelope * (Math.sin(omega * t) + 0.15 * Math.sin(2.003 * omega * t));
		}
	}
	const chords = [
		[38, 57, 62, 66, 69, 76],
		[35, 54, 59, 62, 66, 73],
		[31, 55, 59, 62, 69, 74],
		[33, 57, 61, 64, 69, 71],
		[38, 54, 57, 62, 66, 74],
		[38, 57, 62, 66, 69, 74],
	];
	for (const [bar, chord] of chords.entries()) {
		const start = bar * 1.5;
		note(start, chord[0], 0.26, 0.65);
		for (const [index, key] of chord.slice(1).entries()) {
			note(start + index * 0.024, key, 0.062, 0.52);
		}
		const motif = bar === 5 ? [3] : [4, 5, 3, 2];
		for (const [index, key] of motif.entries()) {
			note(start + index * 0.375, chord[key] + 12, 0.14, 0.18);
			note(start + index * 0.375 + 0.28, chord[key] + 12, 0.035, 0.2);
		}
	}
	for (let i = 0; i < frames; i++) {
		const fade = Math.min(1, ((frames - i) / rate) * 2);
		wav.writeInt16LE(Math.round(31_000 * Math.tanh(mix[i]) * fade), 44 + i * 2);
	}
	return wav;
}
