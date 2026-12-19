import markup from "./studio.html?raw";
import css from "./studio.css?inline";
import { studio, dimensions, draftFilm, fps } from "../domain/studio.mjs";
import { createRenderer, exportMovie } from "./studio-render.mjs";
import { projectControls, projectFile } from "./project-controls.mjs";
import { photoControls } from "./photo-controls.mjs";
import { referenceControls } from "./reference-controls.mjs";

export async function startStudio() {
	const style = document.createElement("style");
	style.textContent = css;
	document.head.append(style);
	const template = document.createElement("template");
	template.innerHTML = markup;
	document.querySelector("main").replaceWith(template.content);
	document.title = "Sardine · Film studio";
	const nav = document.querySelector("#studio-link");
	nav.href = "?lab";
	nav.textContent = "Render lab ↗";
	const root = document.querySelector("#studio");
	const el = (id) => root.querySelector("#" + id);
	const canvas = root.querySelector("canvas"),
		player = root.querySelector("video");
	const cursor = el("cursor"),
		brief = el("brief"),
		look = el("look"),
		length = el("length"),
		size = el("size"),
		shape = el("shape"),
		feedback = el("feedback"),
		make = el("make");
	const info = el("state"),
		links = el("links"),
		progress = el("export-progress"),
		toggle = el("toggle");
	const photos = [],
		urls = [];
	const labels = {
		auto: "Automatic",
		cinema: "Cinema",
		collage: "Photo collage",
		type: "Moving type",
		pixel: "8-bit",
	};
	for (const aspect of Object.keys(studio.formats)) {
		shape.add(new Option(aspect, aspect));
	}
	shape.value = studio.defaultAspect;
	for (const id of studio.looks) {
		look.add(new Option(labels[id], id));
	}
	brief.maxLength = studio.maxBriefLength;
	length.max = studio.maxSeconds;
	length.value = studio.defaultSeconds;
	let movie,
		preview,
		animation = null,
		reference = null,
		busy = false,
		encoding;
	const idle = "Preview is silent. Your media stays on this device.";
	const example = "By the sea";
	const saveProject = el("save-project");
	const cancel = el("cancel");
	cancel.onclick = () => encoding?.abort();
	function pause() {
		cancelAnimationFrame(animation);
		animation = null;
		toggle.textContent = "▶";
		toggle.ariaLabel = "Play preview";
	}
	function edit() {
		player.pause();
		player.hidden = true;
		canvas.hidden = false;
		el("back").hidden = true;
		root.querySelector(".transport").hidden = false;
	}
	function reset() {
		pause();
		edit();
		player.removeAttribute("src");
		player.load();
		for (const url of urls) {
			URL.revokeObjectURL(url);
		}
		urls.length = 0;
		links.replaceChildren();
		saveProject.hidden = false;
		info.textContent = idle;
		progress.hidden = true;
	}
	function draw(index) {
		if (!preview) {
			return;
		}
		preview.draw(index);
		cursor.value = index;
		canvas.getContext("2d").drawImage(preview.canvas, 0, 0);
		el("timecode").textContent =
			(index / fps).toFixed(1) + " / " + (preview.frames / fps).toFixed(1) + " s";
		for (const child of el("sequence").children) {
			child.setAttribute(
				"aria-current",
				String(index >= Number(child.dataset.first) && index < Number(child.dataset.end)),
			);
		}
	}
	function settings() {
		return {
			brief: brief.value.trim(),
			seconds: Number(length.value),
			look: look.value,
			aspect: shape.value,
			uhd: size.value === "uhd",
			photoCount: photos.length,
			reference,
		};
	}
	function currentProject() {
		const options = settings();
		if (!options.brief && !options.photoCount && !reference) {
			options.brief = example;
		}
		return { ...options, photos: photos.map(({ name }) => name), sound: el("sound").checked };
	}
	function rebuild() {
		reset();
		preview?.close();
		preview = null;
		movie = null;
		const opt = settings();
		const hd = dimensions(opt.aspect),
			uhd = dimensions(opt.aspect, true);
		size.options[0].textContent = hd.width + " × " + hd.height;
		size.options[1].textContent =
			(Math.max(uhd.width, uhd.height) === 3840 ? "4K · " : "") + uhd.width + " × " + uhd.height;
		const ready = !!(opt.brief || photos.length || reference);
		make.disabled = saveProject.disabled = busy;
		el("make-label").textContent = ready ? "Create MP4" : "Create example MP4";
		el("project-info").hidden = !photos.length;
		toggle.disabled = busy;
		cursor.disabled = busy;
		try {
			movie = draftFilm(ready ? opt : { ...opt, brief: example });
			if (reference && !opt.brief && !photos.length) {
				info.textContent =
					"Sample scenes use the reference timing. Add your words or photos to personalise them.";
			}
			if (!el("sound").checked) {
				movie.music = 0;
			}
			preview = createRenderer(
				movie,
				photos.map((item) => item.bitmap),
				"cpu",
				true,
			);
			const { width, height } = preview.canvas;
			canvas.width = width;
			canvas.height = height;
			canvas.style.imageRendering = preview.pixel ? "pixelated" : "auto";
			cursor.max = preview.frames - 1;
			el("dimensions").textContent = movie.width + " × " + movie.height + " · " + fps + " fps";
			el("engine-row").hidden = !preview.pixel;
			el("film-info").textContent =
				(ready ? "" : "Example · ") +
				(movie.shots.length === 1 ? "1 scene" : movie.shots.length + " scenes") +
				" · " +
				labels[movie.shots[0].studio.style];
			const strip = el("sequence");
			strip.replaceChildren();
			for (const [i, shot] of movie.shots.entries()) {
				const b = document.createElement("button");
				const begin = shot.studio.startFrame,
					span = Math.round(shot.seconds * fps);
				b.dataset.first = begin;
				b.dataset.end = begin + span;
				b.style.flex = String(span);
				b.ariaLabel = "Scene " + (i + 1) + " at " + (begin / fps).toFixed(1) + " seconds";
				b.textContent = movie.shots.length <= 12 ? String(i + 1) : "";
				b.onclick = () => {
					pause();
					edit();
					draw(begin + Math.min(Math.floor(span / 2), Math.floor(fps * 0.55)));
				};
				strip.append(b);
			}
			draw(Math.min(preview.frames - 1, Math.round(fps * 0.6)));
		} catch (error) {
			info.textContent = error.message;
			movie = null;
			preview = null;
			make.disabled = saveProject.disabled = true;
			cursor.disabled = true;
			toggle.disabled = true;
			el("dimensions").textContent = "";
			el("sequence").replaceChildren();
			el("film-info").textContent = "Check your story";
			canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
		}
	}
	function lock(value) {
		busy = value;
		for (const item of root.querySelectorAll("input,button,select,textarea")) {
			item.disabled = value;
		}
		length.disabled = value || !!reference;
		if (!value) {
			make.disabled = saveProject.disabled = !movie;
			toggle.disabled = cursor.disabled = !preview;
		}
	}
	const showPhotos = photoControls(el, { photos, lock, pause, rebuild });
	function applyReference(value, project) {
		reference = value;
		shape.value = project?.aspect ?? value?.aspect ?? shape.value;
		length.value =
			project?.seconds ?? (value ? Number(value.duration.toFixed(2)) : studio.defaultSeconds);
		length.disabled = !!value;
		root.querySelector(".reference").hidden = !value;
		el("edit-label").textContent = value
			? (value.cuts.length ? value.cuts.length + 1 + " shots" : "1 shot") +
				" · " +
				value.duration.toFixed(1) +
				" s" +
				(value.cuts.length ? " · " + value.transition : "") +
				(value.look ? " · " + labels[value.look] : "")
			: "";
		feedback.textContent = "";
		el("social").hidden = true;
		rebuild();
	}
	el("clear-reference").onclick = () => applyReference(null);
	projectControls(el, {
		lock,
		current: currentProject,
		restore(project, images) {
			for (const item of photos) {
				item.bitmap.close();
			}
			photos.splice(0, photos.length, ...images);
			brief.value = project.brief;
			look.value = project.look;
			size.value = project.uhd ? "uhd" : "hd";
			el("sound").checked = project.sound;
			el("backend").value = "auto";
			el("url").value = el("agent-reply").value = "";
			showPhotos();
			applyReference(project.reference, project);
		},
	});
	referenceControls(el, { lock, pause, applyReference });
	window.addEventListener("pagehide", () => {
		encoding?.abort();
		pause();
	});
	for (const b of root.querySelectorAll("[data-idea]")) {
		b.onclick = () => {
			brief.value = b.dataset.idea;
			look.value = "auto";
			rebuild();
		};
	}
	for (const field of [brief, look, length, shape, size, el("sound"), el("backend")]) {
		field.oninput = rebuild;
	}
	cursor.oninput = () => {
		pause();
		draw(cursor.valueAsNumber);
	};
	el("back").onclick = edit;
	toggle.onclick = () => {
		if (animation !== null) {
			pause();
			return;
		}
		toggle.textContent = "Ⅱ";
		toggle.ariaLabel = "Pause preview";
		const from = performance.now() - (cursor.valueAsNumber / fps) * 1000;
		function step(now) {
			const frame = Math.max(0, Math.floor(((now - from) / 1000) * fps)) % preview.frames;
			if (frame !== cursor.valueAsNumber) {
				draw(frame);
			}
			animation = requestAnimationFrame(step);
		}
		animation = requestAnimationFrame(step);
	};
	function download(blob, name, title) {
		const a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		a.download = name;
		a.textContent = title;
		urls.push(a.href);
		links.append(a);
		return a.href;
	}
	make.onclick = async () => {
		if (!movie || busy) {
			return;
		}
		reset();
		lock(true);
		progress.hidden = false;
		progress.max = preview.frames;
		progress.value = 0;
		const opt = currentProject();
		encoding = new AbortController();
		cancel.hidden = false;
		cancel.disabled = false;
		info.textContent = "Checking the encoder…";
		try {
			const result = await exportMovie(
				movie,
				photos.map((p) => p.bitmap),
				el("backend").value,
				(index) => {
					progress.value = index + 1;
					draw(index);
					info.textContent =
						"Rendering " + (index + 1) + " of " + preview.frames + " frames locally.";
				},
				encoding.signal,
			);
			const name = "sardine-" + movie.width + "x" + movie.height;
			const url = download(result.blob, name + ".mp4", "Save MP4 ↓");
			const plan = {
				...opt,
				frames: result.report.frames,
				backend: result.backend,
				elapsedMs: result.report.elapsedMs,
				recipe: movie,
			};
			download(projectFile(plan), name + ".json", "Save project JSON ↓");
			saveProject.hidden = true;
			player.src = url;
			player.hidden = false;
			canvas.hidden = true;
			root.querySelector(".transport").hidden = true;
			el("back").hidden = false;
			info.textContent =
				result.backend +
				" · " +
				(result.report.elapsedMs / 1000).toFixed(2) +
				" s · " +
				(result.blob.size / 1e6).toFixed(2) +
				(opt.sound ? " MB · H.264 + AAC" : " MB · H.264 · silent");
		} catch (error) {
			info.textContent = encoding.signal.aborted
				? "Export cancelled. You can continue editing."
				: "Export failed. " + error.message;
		} finally {
			cancel.hidden = true;
			encoding = null;
			lock(false);
			progress.hidden = true;
		}
	};
	await Promise.all(
		["Pixel", "Jakarta800", "Displaynormal"].map((name) => document.fonts.load("16px " + name)),
	);
	rebuild();
}
