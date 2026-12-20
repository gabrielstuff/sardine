import { computed, ref, shallowRef, onMounted, onUnmounted, watch } from "vue";
import { draftFilm, fps, sampleRate } from "@lab/domain/studio.mjs";
import { studioScore } from "@lab/domain/studio-score.mjs";
import { createPreview, exportMovie } from "@lab/browser/studio-render.mjs";
import { projectFile } from "./useProject";
import type { useProject } from "./useProject";
import { errorMessage } from "../utils/errors";

type Film = ReturnType<typeof draftFilm>;
type FilmInput = Pick<
	ReturnType<typeof useProject>,
	"project" | "composition" | "photos" | "backend"
>;
export type Scene = ReturnType<typeof filmstrip>[number];

// Render small, caption-free stills. The timeline crops each image to its clip width.
export function filmstrip(film: Film, images: Array<ImageBitmap>) {
	const renderer = createPreview(film, images, 240);
	try {
		return film.shots.map(({ studio, seconds }) => {
			const start = studio.startFrame;
			if (start === undefined) {
				throw new Error("Missing scene start frame.");
			}
			const length = Math.round(seconds * fps);
			const sample = start + Math.min(Math.floor(length / 2), Math.floor(fps * 0.55));
			renderer.draw(sample, { captions: false });
			const src = renderer.canvas.toDataURL("image/jpeg", 0.86);
			return { start, length, sample, title: studio.text, src };
		});
	} finally {
		renderer.close();
	}
}

export function useFilm({ project, composition, photos, backend }: FilmInput) {
	const canvas = ref<HTMLCanvasElement | null>(null),
		player = ref<HTMLVideoElement | null>(null);
	const movie = shallowRef<Film | null>(null),
		scenes = shallowRef<Array<Scene>>([]),
		soundtrack = shallowRef<Float32Array<ArrayBuffer> | null>(null);
	const score = computed(() => (project.value.sound ? soundtrack.value : null));
	const frame = ref(0),
		frames = ref(0),
		playing = ref(false),
		encoding = ref(false);
	const result = ref<{ name: string; url: string; plan: string } | null>(null),
		status = ref(""),
		error = ref("");
	let preview: ReturnType<typeof createPreview> | null = null;
	let request = 0;
	let controller: AbortController | null = null;
	let audio: AudioContext | undefined;
	let track: AudioBufferSourceNode | null = null;
	const images = () => photos.value.map((item) => item.bitmap);
	function pause() {
		playing.value = false;
		cancelAnimationFrame(request);
		track?.stop();
		track = null;
	}
	function draw(index: number) {
		if (!preview) {
			return;
		}
		frame.value = index;
		preview.draw(index);
		canvas.value?.getContext("2d")?.drawImage(preview.canvas, 0, 0);
	}
	function edit() {
		player.value?.pause();
		if (result.value) {
			URL.revokeObjectURL(result.value.url);
			URL.revokeObjectURL(result.value.plan);
			result.value = null;
		}
		status.value = "";
	}
	function resumeEditing() {
		edit();
		draw(frame.value);
	}
	function seek(index: number) {
		const target = Math.max(0, Math.min(frames.value - 1, index));
		if (player.value) {
			player.value.pause();
			player.value.currentTime = target / fps;
			frame.value = target;
			return;
		}
		pause();
		draw(target);
	}
	const now = () => (track && audio ? audio.currentTime : performance.now() / 1000);
	function toggle() {
		if (playing.value) {
			return pause();
		}
		if (!preview || encoding.value) {
			return;
		}
		if (frame.value === frames.value - 1) {
			draw(0);
		}
		if (score.value && typeof AudioContext !== "undefined") {
			audio ??= new AudioContext();
			void audio.resume();
			const buffer = audio.createBuffer(1, score.value.length, sampleRate);
			buffer.copyToChannel(score.value, 0);
			track = audio.createBufferSource();
			track.buffer = buffer;
			track.loop = true;
			track.connect(audio.destination);
			track.start(0, frame.value / fps);
		}
		playing.value = true;

		const start = now() - frame.value / fps;
		function tick() {
			const index = Math.max(0, Math.floor((now() - start) * fps)) % frames.value;
			if (index !== frame.value) {
				draw(index);
			}
			request = requestAnimationFrame(tick);
		}
		request = requestAnimationFrame(tick);
	}
	function rebuild() {
		pause();
		edit();
		error.value = "";
		preview?.close();
		preview = null;
		movie.value = null;
		scenes.value = [];
		frames.value = 0;
		frame.value = 0;
		try {
			if (!canvas.value) {
				return;
			}
			const film = draftFilm(composition.value);
			const bitmaps = images();
			preview = createPreview(film, bitmaps);
			const { width, height } = preview.canvas;
			Object.assign(canvas.value, { width, height });
			canvas.value.style.imageRendering = preview.pixel ? "pixelated" : "auto";
			frames.value = preview.frames;
			scenes.value = filmstrip(film, bitmaps);
			movie.value = film;
			draw(0);
		} catch (error_) {
			error.value = errorMessage(error_);
		}
	}
	// Captions do not change the soundtrack. Synthesise once per rhythm.
	const rhythm = computed(() =>
		movie.value?.music
			? [movie.value.shots[0]?.studio.style, ...scenes.value.map((s) => s.length)].join()
			: null,
	);
	watch(rhythm, (value) => {
		soundtrack.value = value ? studioScore(movie.value, frames.value) : null;
	});
	watch([backend, () => project.value.sound], ([, sound], [, previous]) => {
		resumeEditing();
		if (sound !== previous && playing.value) {
			pause();
			toggle();
		}
	});
	function cancel() {
		controller?.abort();
	}
	async function render() {
		if (!movie.value || encoding.value) {
			return;
		}
		pause();
		edit();
		const options = project.value;
		const film = options.sound ? movie.value : { ...movie.value, music: 0 };
		controller = new AbortController();
		encoding.value = true;
		status.value = "Checking your encoder…";
		try {
			const {
				blob,
				backend: engine,
				report,
			} = await exportMovie(
				{ movie: film, images: images(), backend: backend.value, audio: score.value },
				(index: number) => {
					draw(index);
					status.value = "Rendering frame " + (index + 1) + " of " + frames.value;
				},
				controller.signal,
			);
			const plan = {
				...options,
				frames: report.frames,
				backend: engine,
				elapsedMs: report.elapsedMs,
				recipe: film,
			};
			result.value = {
				name: "sardine-" + film.width + "x" + film.height,
				url: URL.createObjectURL(blob),
				plan: URL.createObjectURL(projectFile(plan)),
			};
			frame.value = 0;
			status.value =
				engine +
				" · " +
				(report.elapsedMs / 1000).toFixed(2) +
				" s · " +
				(blob.size / 1e6).toFixed(2) +
				" MB · H.264" +
				(options.sound ? " + AAC" : " · silent");
		} catch (error_) {
			status.value = controller.signal.aborted
				? "Export cancelled. You can continue editing."
				: "Export failed. " + errorMessage(error_);
		} finally {
			encoding.value = false;
			controller = null;
		}
	}
	function stop() {
		cancel();
		pause();
	}
	let unwatch: (() => void) | undefined;
	onMounted(async () => {
		window.addEventListener("pagehide", stop);
		await Promise.allSettled(
			["Pixel", "Jakarta800", "Displaynormal"].map((name) => document.fonts.load("16px " + name)),
		);
		if (canvas.value) {
			rebuild();
			unwatch = watch([composition, photos], rebuild);
		}
	});
	onUnmounted(() => {
		window.removeEventListener("pagehide", stop);
		unwatch?.();
		stop();
		edit();
		preview?.close();
		void audio?.close();
	});
	return {
		canvas,
		player,
		movie,
		scenes,
		score,
		frame,
		frames,
		playing,
		encoding,
		result,
		status,
		error,
		pause,
		seek,
		resumeEditing,
		toggle,
		render,
		cancel,
	};
}
