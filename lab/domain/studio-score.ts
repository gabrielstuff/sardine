import { elementAt } from "./sequence.ts";
interface MusicSource {
	fps: number;
	music: number;
	shots: Array<{ seconds: number; studio?: { order: number; style: string } }>;
}
import { midiFrequency } from "./music.ts";
import { sampleRate } from "./studio.ts";
export function studioScore(movie: MusicSource, frames: number) {
	const samples = new Float32Array((frames * sampleRate) / movie.fps);
	if (!movie.music) {
		return samples;
	}
	const beat = movie.shots[0]?.studio?.style === "pixel" ? 0.32 : 0.5;
	function add(at: number, note: number, level: number, decay: number) {
		const start = Math.round(at * sampleRate);
		const speed = (2 * Math.PI * midiFrequency(note)) / sampleRate;
		for (let i = 0; i < sampleRate * 1.6 && i + start < samples.length; i++) {
			const phase = i * speed,
				t = i / sampleRate;
			samples[i + start] =
				(samples[i + start] ?? 0) +
				movie.music *
					level *
					(Math.sin(phase) + 0.2 * Math.sin(phase * 2.003)) *
					Math.exp(-t * decay) *
					Math.min(1, t * 120, (samples.length - i - start) / 2000);
		}
	}
	let elapsed = 0;
	for (const shot of movie.shots) {
		if (!shot.studio) {
			throw new Error("Missing Studio score layout.");
		}
		const root = elementAt([50, 46, 53, 48], shot.studio.order % 4);
		add(elapsed, root - 12, 0.68, 2.4);
		const span = Math.round(shot.seconds * movie.fps) / movie.fps;
		for (let i = 0; i * beat < span - 0.08; i++) {
			add(elapsed + i * beat, root + elementAt([12, 19, 24, 15, 19, 27, 24, 19], i % 8), 0.35, 5.2);
		}
		elapsed += span;
	}
	return samples;
}
