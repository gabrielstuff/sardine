import { readProject, projectPhotos } from "../domain/project.mjs";
import { decodePhotos } from "./decode-photos.mjs";

export function projectFile(plan) {
	return new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" });
}

export function projectControls(el, { lock, restore, current }) {
	const project = el("project-file"),
		originals = el("originals"),
		errorMessage = el("project-error"),
		restorePanel = el("restore");
	originals.accept = el("photos").accept;
	let pending;
	function clear() {
		pending = null;
		restorePanel.hidden = true;
		errorMessage.hidden = true;
	}
	function fail(message) {
		errorMessage.textContent = message;
		errorMessage.hidden = false;
	}
	el("dismiss-restore").onclick = clear;
	el("open-project").onclick = () => project.click();
	el("select-originals").onclick = () => originals.click();
	project.onchange = async () => {
		const file = project.files[0];
		project.value = "";
		if (!file) {
			return;
		}
		clear();
		lock(true);
		try {
			if (file.size > 128 * 1024) {
				throw Error("Choose a smaller Sardine project JSON file.");
			}
			const plan = readProject(JSON.parse(await file.text()));
			if (plan.photoCount) {
				pending = plan;
				el("restore-message").textContent =
					"Select these " + plan.photoCount + " photos in any order. " + plan.photos.join(", ");
				restorePanel.hidden = false;
			} else {
				restore(plan, []);
			}
		} catch (error) {
			fail(
				error instanceof SyntaxError ? "Choose a valid Sardine project JSON file." : error.message,
			);
		} finally {
			lock(false);
		}
	};
	originals.onchange = async () => {
		const files = [...originals.files];
		originals.value = "";
		if (!pending || !files.length) {
			return;
		}
		lock(true);
		try {
			const inputs = projectPhotos(pending.photos, files);
			const images = await decodePhotos(inputs, (number, count) => {
				el("restore-message").textContent = "Opening photo " + number + " of " + count;
			});
			restore(pending, images);
			clear();
		} catch (error) {
			fail(error.message);
		} finally {
			lock(false);
		}
	};
	el("save-project").onclick = () => {
		const a = document.createElement("a");
		const url = URL.createObjectURL(projectFile(current()));
		a.href = url;
		a.download = "sardine-project.json";
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 30_000);
	};
}
