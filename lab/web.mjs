import {
	AudioBufferSource,
	BufferTarget,
	CanvasSource,
	Mp4OutputFormat,
	Output,
	Quality,
} from "mediabunny";
import { films, paint, score, frames, fps, sampleRate } from "./films.mjs";

const $ = (s) => document.querySelector(s);
const preview = $("canvas"),
	player = $("video"),
	progress = $("progress"),
	seek = $("#seek"),
	statusText = $("#status");
const urls = [];
let selected = films[0],
	playing = false,
	anim;
function show(n) {
	paint(preview, selected, n);
	seek.value = n;
	$("output").textContent = (n / fps).toFixed(1) + " / 12 s";
}
function pause() {
	playing = false;
	cancelAnimationFrame(anim);
	$("#play").textContent = "▶";
	$("#play").ariaLabel = "Play preview";
}
function clear() {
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
function select(film) {
	pause();
	clear();
	selected = film;
	for (const btn of document.querySelectorAll("li button")) {
		btn.setAttribute("aria-pressed", String(btn.dataset.id === film.id));
	}
	show(0);
}
for (const [i, film] of films.entries()) {
	const item = document.createElement("li"),
		btn = document.createElement("button");
	btn.innerHTML =
		'<span class="number">0' +
		(i + 1) +
		"</span><strong>" +
		film.title +
		"<small>" +
		film.style +
		'</small></strong><span class="time">—</span>';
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
	function loop(now) {
		show(Math.max(0, Math.floor(((now - start) * fps) / 1000)) % frames);
		anim = requestAnimationFrame(loop);
	}
	anim = requestAnimationFrame(loop);
};
seek.oninput = () => {
	pause();
	show(Number(seek.value));
};
$("select").onchange = () => {
	for (const element of document.querySelectorAll(".time")) {
		element.textContent = "—";
	}
	select(selected);
};
function fileDownload(blob, filename, title) {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(blob);
	urls.push(a.href);
	a.download = filename;
	a.textContent = title;
	$("#files").append(a);
	return a.href;
}

async function encode(film, width) {
	const started = performance.now();
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = (width * 16) / 9;
	const output = new Output({
		format: new Mp4OutputFormat({ fastStart: "in-memory" }),
		target: new BufferTarget(),
	});
	const video = new CanvasSource(canvas, {
		codec: "avc",
		quality: new Quality("high"),
		keyFrameInterval: 2,
	});
	const sound = new AudioBufferSource({ codec: "aac", quality: new Quality("high") });
	output.addVideoTrack(video, { frameRate: fps });
	output.addAudioTrack(sound);
	await output.start();
	const data = score(film);
	const buffer = new AudioBuffer({ length: data.length, sampleRate, numberOfChannels: 1 });
	buffer.copyToChannel(data, 0);
	await sound.add(buffer);
	sound.close();
	for (let n = 0; n < frames; n++) {
		paint(canvas, film, n);
		await video.add(n / fps, 1 / fps);
		if (n % 6 === 0) {
			show(n);
			progress.value = n;
			statusText.textContent = "Drawing frame " + (n + 1) + " of " + frames + " on this device.";
		}
	}
	video.close();
	await output.finalize();
	const blob = new Blob([output.target.buffer], { type: "video/mp4" });
	const report = {
		film: film.id,
		width,
		height: canvas.height,
		fps,
		frames,
		bytes: blob.size,
		elapsedMs: Math.round(performance.now() - started),
		runtime: "browser",
		cloudRenderUsd: 0,
		source: location.origin,
	};
	return { blob, report };
}
$("#render").onclick = async () => {
	pause();
	clear();
	const controls = document.querySelectorAll("button,input,select");
	for (const el of controls) {
		el.disabled = true;
	}
	try {
		const { blob, report } = await encode(selected, Number($("select").value));
		const name = selected.id + "-" + report.width;
		const url = fileDownload(blob, name + ".mp4", "Save MP4 ↓");
		fileDownload(
			new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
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
			"Export failed. Try Chrome with H.264 and AAC support. " + error.message;
	} finally {
		for (const el of controls) {
			el.disabled = false;
		}
	}
};
select(films.find((f) => f.id === location.hash.slice(1)) ?? films[0]);
