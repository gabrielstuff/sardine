import { studio } from "../domain/studio.mjs";
import { decodePhotos } from "./decode-photos.mjs";

export function photoControls(el, { photos, lock, pause, rebuild }) {
	const feedback = el("feedback");
	function showPhotos() {
		const strip = el("pictures");
		strip.replaceChildren();
		el("photo-count").textContent = photos.length
			? photos.length + " / " + studio.maxPhotos
			: "Select or drop images";
		for (const [i, { bitmap, name }] of photos.entries()) {
			const card = document.createElement("div");
			card.className = "thumb";
			const pic = document.createElement("canvas");
			pic.width = 130;
			pic.height = 110;
			pic.ariaLabel = name;
			const ratio = Math.max(pic.width / bitmap.width, pic.height / bitmap.height);
			pic
				.getContext("2d")
				.drawImage(
					bitmap,
					(pic.width - bitmap.width * ratio) / 2,
					(pic.height - bitmap.height * ratio) / 2,
					bitmap.width * ratio,
					bitmap.height * ratio,
				);
			const controls = document.createElement("div");
			for (const [action, symbol] of [
				["Move left", "←"],
				["Remove", "×"],
			]) {
				const button = document.createElement("button");
				button.textContent = symbol;
				button.ariaLabel = action + " photo " + (i + 1);
				if (action === "Move left" && !i) {
					button.hidden = true;
				}
				button.onclick = () => {
					if (action === "Remove") {
						photos.splice(i, 1)[0].bitmap.close();
					} else if (i) {
						[photos[i - 1], photos[i]] = [photos[i], photos[i - 1]];
					}
					feedback.textContent = "";
					showPhotos();
					rebuild();
				};
				controls.append(button);
			}
			card.append(pic, controls);
			strip.append(card);
		}
	}
	async function addPhotos(files) {
		if (drop.disabled || !files.length) {
			return;
		}
		if (files.length + photos.length > studio.maxPhotos) {
			feedback.textContent = "Select up to " + studio.maxPhotos + " photos.";
			return;
		}
		pause();
		lock(true);
		try {
			const added = await decodePhotos(files, (number, count) => {
				feedback.textContent = "Preparing photo " + number + " of " + count;
			});
			photos.push(...added);
			feedback.textContent = "";
			showPhotos();
			rebuild();
		} catch (error) {
			feedback.textContent = error.message;
		} finally {
			lock(false);
		}
	}
	const drop = el("add-photos");
	drop.onclick = () => el("photos").click();
	el("photos").onchange = (event) => {
		void addPhotos([...event.target.files]);
		event.target.value = "";
	};
	drop.ondragover = (e) => {
		e.preventDefault();
		drop.classList.add("over");
	};
	drop.ondragleave = () => drop.classList.remove("over");
	drop.ondrop = (e) => {
		e.preventDefault();
		drop.classList.remove("over");
		void addPhotos([...e.dataTransfer.files]);
	};

	return showPhotos;
}
