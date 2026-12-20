import { studio } from "../domain/studio.ts";
import { hasPixelGrid, mediaURL, readEdit } from "../domain/edit.ts";
function waitForVideo(video: HTMLVideoElement, name: "loadeddata" | "seeked", signal: AbortSignal) {
	return new Promise<void>((resolve, reject) => {
		const finish = (err?: Error) => {
			clearTimeout(timer);
			video.removeEventListener(name, ready);
			video.removeEventListener("error", failed);
			signal.removeEventListener("abort", cancel);
			if (err) {
				reject(err);
			} else {
				resolve();
			}
		};
		const failed = () =>
			finish(
				new Error(
					"The browser cannot read that link. Use a direct video link with sharing enabled, or select your own video file.",
				),
			);
		const cancel = () => finish(new DOMException("Cancelled", "AbortError"));
		const ready = () => finish();
		const timer = setTimeout(failed, 12_000);
		video.addEventListener(name, ready);
		video.addEventListener("error", failed);
		signal.addEventListener("abort", cancel);
		if (signal.aborted) {
			cancel();
		}
	});
}
export async function inspectVideo(
	source: string | Blob,
	signal: AbortSignal,
	progress: (at: number, duration: number) => void,
) {
	const local = typeof source !== "string";
	const remote = local ? null : mediaURL(source);
	if (
		remote &&
		/(^|\.)(instagram\.com|youtube\.com|youtu\.be|tiktok\.com)$/i.test(remote.hostname)
	) {
		throw new Error("This link opens a social page. Choose your video file or use an agent below.");
	}
	const target = local ? URL.createObjectURL(source) : mediaURL(source).href;
	const video = document.createElement("video");
	video.muted = true;
	video.playsInline = true;
	video.preload = "auto";
	video.crossOrigin = "anonymous";
	try {
		const ready = waitForVideo(video, "loadeddata", signal);
		video.src = target;
		await ready;
		const duration = Math.min(video.duration, studio.maxSeconds);
		if (!Number.isFinite(duration) || duration < 1) {
			throw new Error("Select at least one second of video.");
		}
		const sample = document.createElement("canvas");
		sample.width = 32;
		sample.height = 24;
		const ctx = sample.getContext("2d", { willReadFrequently: true });
		const frames = [];
		const detail = document.createElement("canvas");
		const edge = Math.min(256, video.videoWidth, video.videoHeight);
		detail.width = detail.height = edge;
		const crop = detail.getContext("2d", { willReadFrequently: true });
		if (!ctx || !crop) {
			throw new Error("Cannot read video frames from this browser.");
		}
		const interval = Math.max(1, Math.floor((duration * studio.samplesPerSecond) / 3));
		for (let i = 0; i < Math.floor(duration * studio.samplesPerSecond); i++) {
			const at = i / studio.samplesPerSecond;
			if (i) {
				const seek = waitForVideo(video, "seeked", signal);
				video.currentTime = at;
				await seek;
			}
			ctx.drawImage(video, 0, 0, sample.width, sample.height);
			let pixel = false;
			if (i % interval === 0) {
				crop.drawImage(
					video,
					Math.floor((video.videoWidth - edge) / 2),
					Math.floor((video.videoHeight - edge) / 2),
					edge,
					edge,
					0,
					0,
					edge,
					edge,
				);
				pixel = hasPixelGrid(crop.getImageData(0, 0, edge, edge));
			}
			frames.push({
				at,
				pixel,
				width: sample.width,
				data: ctx.getImageData(0, 0, sample.width, sample.height).data,
			});
			progress(at, duration);
		}
		return readEdit(frames, duration, video.videoWidth, video.videoHeight);
	} finally {
		video.removeAttribute("src");
		video.load();
		if (local) {
			URL.revokeObjectURL(target);
		}
	}
}
