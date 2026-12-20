import { encodeFrames } from "./encode-mp4.ts";
import type { Film } from "../domain/scene.ts";
import { context2D } from "../domain/surface.ts";
import { films, paint, paintScene, score, frames, fps } from "../films.ts";
import { previewResolution, resolutions, seconds } from "../domain/render-settings.ts";

async function encodeMp4(
	film: Film,
	{ width, height }: typeof previewResolution,
	onProgress: (index: number) => void,
) {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	// Keep one raster path throughout the film. Only tested scenes opt into acceleration.
	const preferReadback = width < (film.acceleratedCanvasMinWidth ?? Infinity);
	const context = context2D(canvas, preferReadback);
	return encodeFrames(
		{
			canvas,
			frames,
			filmId: film.id,
			draw: (index) => paintScene(context, width, height, film, index),
			audio: score(film),
		},
		onProgress,
	);
}

function $<K extends keyof HTMLElementTagNameMap>(selector: K): HTMLElementTagNameMap[K];
function $<T extends HTMLElement = HTMLElement>(selector: string): T;
function $(selector: string) {
	const el = document.querySelector<HTMLElement>(selector);
	if (!el) {
		throw new Error("Missing render control " + selector);
	}
	return el;
}
startLab();
function startLab() {
	document.title = "Sardine · Render lab";
	const preview = $("canvas"),
		player = $("video"),
		progress = $("progress"),
		seek = $<HTMLInputElement>("#seek"),
		statusText = $("#status");
	Object.assign(preview, previewResolution);
	progress.max = frames;
	seek.max = String(frames - 1);
	$(".index").textContent = `RENDER LAB  /  ${seconds} SECONDS  /  ${fps} FPS`;
	$("#film-count").textContent = films.length + (films.length === 1 ? " film" : " films");
	for (const { width, height } of resolutions) {
		$("select").add(new Option(width + " × " + height, String(width)));
	}
	const urls: Array<string> = [];
	let selected = films[0],
		playing = false,
		previewRequest = 0;
	function showFrame(frameIndex: number) {
		paint(preview, selected, frameIndex);
		seek.value = String(frameIndex);
		$("output").textContent = (frameIndex / fps).toFixed(1) + " / " + seconds + " s";
	}
	function pause() {
		playing = false;
		cancelAnimationFrame(previewRequest);
		$("#play").textContent = "▶";
		$("#play").ariaLabel = "Play preview";
	}
	function clearExport() {
		player.pause();
		player.removeAttribute("src");
		player.load();
		for (const url of urls) {
			URL.revokeObjectURL(url);
		}
		urls.length = 0;
		$("#files").replaceChildren();
		player.hidden = true;
		preview.hidden = false;
		$("aside").hidden = false;
		progress.value = 0;
		statusText.textContent = "Preview is silent. Render to hear the soundtrack.";
	}
	function select(film: Film) {
		pause();
		clearExport();
		selected = film;
		for (const btn of document.querySelectorAll<HTMLButtonElement>("li button")) {
			btn.setAttribute("aria-pressed", String(btn.dataset.id === film.id));
		}
		showFrame(0);
	}
	for (const film of films) {
		const item = document.createElement("li"),
			btn = document.createElement("button");
		const number = document.createElement("span");
		number.className = "number";
		number.textContent = film.episode;
		const title = document.createElement("strong");
		const style = document.createElement("small");
		style.textContent = film.style;
		title.append(film.title, style);
		const duration = document.createElement("span");
		duration.className = "time";
		duration.textContent = "—";
		btn.append(number, title, duration);
		btn.dataset.id = film.id;
		btn.onclick = () => select(film);
		item.append(btn);
		$("ol").append(item);
	}
	$("#play").onclick = () => {
		if (playing) {
			pause();
			return;
		}
		playing = true;
		$("#play").ariaLabel = "Pause preview";
		$("#play").textContent = "Ⅱ";
		const start = performance.now() - (Number(seek.value) / fps) * 1000;
		function loop(now: number) {
			showFrame(Math.max(0, Math.floor(((now - start) * fps) / 1000)) % frames);
			previewRequest = requestAnimationFrame(loop);
		}
		previewRequest = requestAnimationFrame(loop);
	};
	seek.oninput = () => {
		pause();
		showFrame(Number(seek.value));
	};
	$("select").onchange = () => {
		for (const element of document.querySelectorAll(".time")) {
			element.textContent = "—";
		}
		select(selected);
	};
	function fileDownload(blob: Blob, filename: string, title: string) {
		const a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		urls.push(a.href);
		a.download = filename;
		a.textContent = title;
		$("#files").append(a);
		return a.href;
	}

	$("#render").onclick = async () => {
		pause();
		clearExport();
		const controls = document.querySelectorAll<
			HTMLButtonElement | HTMLInputElement | HTMLSelectElement
		>("button,input,select");
		for (const el of controls) {
			el.disabled = true;
		}
		try {
			const { blob, report } = await encodeMp4(
				selected,
				resolutions[$("select").selectedIndex],
				(frameIndex) => {
					showFrame(frameIndex);
					progress.value = frameIndex;
					statusText.textContent =
						"Drawing frame " + (frameIndex + 1) + " of " + frames + " on this device.";
				},
			);
			const summary = { ...report, source: location.origin };
			const name = selected.id + "-" + report.width;
			const url = fileDownload(blob, name + ".mp4", "Save MP4 ↓");
			fileDownload(
				new Blob([JSON.stringify(summary, null, 2)], { type: "application/json" }),
				name + ".json",
				"Cost report ↓",
			);
			player.src = url;
			player.hidden = false;
			preview.hidden = true;
			$("aside").hidden = true;
			const duration = (report.elapsedMs / 1000).toFixed(2) + " s";
			progress.value = frames;
			statusText.textContent =
				duration + " · " + (blob.size / 1_000_000).toFixed(2) + " MB · H.264 + AAC";
			$('button[aria-pressed="true"] .time').textContent = duration;
		} catch (error) {
			statusText.textContent =
				"Export failed. Try Chrome with H.264 and AAC support. " +
				(error instanceof Error ? error.message : "");
		} finally {
			for (const el of controls) {
				el.disabled = false;
			}
		}
	};
	select(films.find((f) => f.id === location.hash.slice(1)) ?? films[0]);
}
