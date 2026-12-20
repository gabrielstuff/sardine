import type { ManualSettings } from "@lab/domain/contracts.ts";
import type { EditPlan, Project, Photo, Snapshot, Progress } from "../types";
import { takeFiles } from "../utils/file-input";
import { errorMessage } from "@lab/domain/errors.ts";
import { ref, shallowRef, computed, onUnmounted } from "vue";
import { readProject, projectPhotos } from "@lab/domain/project.ts";
import { studio } from "@lab/domain/studio.ts";
import { decodePhotos } from "@lab/browser/decode-photos.ts";

export function projectFile(plan: Project) {
	return new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" });
}

const defaultExample = { name: "Coast", brief: "By the Sea", look: "auto" };
export const examples = [
	defaultExample,
	{ name: "City", brief: "Tokyo at night", look: "auto" },
	{ name: "Alpine", brief: "Alpine trails", look: "auto" },
	{ name: "8-bit", brief: "Pixel sunset", look: "pixel" },
];
export const photoTypes = "image/jpeg,image/png,image/webp,image/avif";
function validatePhotos(photos: Array<Photo>, selected: Array<File>) {
	if (photos.length + selected.length > studio.maxPhotos) {
		throw new Error("Select up to " + studio.maxPhotos + " photos.");
	}
	const names = new Set(photos.map((photo) => photo.name));
	for (const { name } of selected) {
		if (names.has(name)) {
			throw new Error("Each photo needs a unique filename. Rename " + name + " and try again.");
		}
		names.add(name);
	}
}
export function useProject() {
	const brief = ref(""),
		aspect = ref(studio.exampleAspect),
		seconds = ref(studio.defaultSeconds),
		look = ref(studio.defaultLook);
	const size = ref("hd"),
		sound = ref(true),
		backend = ref("auto");
	const photos = shallowRef<Array<Photo>>([]),
		reference = shallowRef<EditPlan | null>(null),
		manualSettings = shallowRef<ManualSettings | null>(null),
		projectRevision = ref(0),
		pending = shallowRef<Project | null>(null);
	const loading = ref(false),
		notice = ref(""),
		fileError = ref(""),
		tab = ref("Story");
	const example = computed(() => !brief.value.trim() && !photos.value.length && !reference.value);
	const composition = computed(() => ({
		brief: example.value ? defaultExample.brief : brief.value.trim(),
		seconds: seconds.value,
		look: look.value,
		aspect: aspect.value,
		uhd: size.value === "uhd",
		photoCount: photos.value.length,
		reference: reference.value,
	}));
	const project = computed<Project>(() => ({
		...composition.value,
		sound: sound.value,
		photos: photos.value.map((item) => item.name),
		...(manualSettings.value && { manualSettings: manualSettings.value }),
	}));
	function setReference(edit: EditPlan | null) {
		if (edit) {
			// Replacing a reference keeps the original manual settings.
			if (!manualSettings.value) {
				const duration = seconds.value;
				manualSettings.value = {
					aspect: aspect.value,
					seconds:
						Number.isFinite(duration) && duration >= 1 && duration <= studio.maxSeconds
							? duration
							: studio.defaultSeconds,
				};
			}
			aspect.value = edit.aspect;
			seconds.value = Number(edit.duration.toFixed(2));
		} else if (manualSettings.value) {
			if (aspect.value === reference.value?.aspect) {
				aspect.value = manualSettings.value.aspect;
			}
			seconds.value = manualSettings.value.seconds;
			manualSettings.value = null;
		}
		reference.value = edit;
	}
	function save() {
		const a = document.createElement("a");
		const url = URL.createObjectURL(projectFile(project.value));
		a.href = url;
		a.download = "sardine-project.json";
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 30_000);
	}
	function clearPhotos() {
		for (const { bitmap } of photos.value) {
			bitmap.close();
		}
	}
	onUnmounted(clearPhotos);
	function restore(plan: Project, images: Array<Photo>) {
		clearPhotos();
		fileError.value = "";
		photos.value = images;
		brief.value = plan.brief;
		look.value = plan.look;
		backend.value = "auto";
		size.value = plan.uhd ? "uhd" : "hd";
		sound.value = plan.sound;
		reference.value = plan.reference;
		manualSettings.value = plan.manualSettings ?? null;
		aspect.value = plan.aspect;
		seconds.value = plan.seconds;
		tab.value = images.length ? "Photos" : "Story";
		pending.value = null;
		projectRevision.value++;
	}
	async function restoreSnapshot({ project: plan, files }: Snapshot, progress: Progress) {
		const images = await decodePhotos(
			projectPhotos(plan.photos, files),
			(n: number, count: number) => {
				progress("Decoding photo " + n + " of " + count);
			},
		);
		restore(plan, images);
	}
	async function load(task: () => Promise<void>) {
		if (loading.value) {
			return;
		}
		loading.value = true;
		fileError.value = "";
		try {
			await task();
		} catch (error) {
			fileError.value =
				error instanceof SyntaxError
					? "Choose a valid Sardine project JSON file."
					: errorMessage(error);
		} finally {
			loading.value = false;
			notice.value = "";
		}
	}
	function open(event: Event) {
		const [file] = takeFiles(event);
		if (!file) {
			return;
		}
		void load(async () => {
			pending.value = null;
			if (file.size > 128 * 1024) {
				throw new Error("Choose a smaller Sardine project JSON file.");
			}
			const plan: Project = readProject(JSON.parse(await file.text()));
			if (plan.photoCount) {
				pending.value = plan;
			} else {
				restore(plan, []);
			}
		});
	}
	function add(files: FileList | Array<File> | undefined, originals = false) {
		if (!files) {
			return;
		}
		const selected = [...files];
		if (!selected.length) {
			return;
		}
		void load(async () => {
			const plan = originals ? pending.value : null;
			if (originals && !plan) {
				throw new Error("Open a project before selecting originals.");
			}
			if (!plan) {
				validatePhotos(photos.value, selected);
			}
			const input: Array<File> = plan ? projectPhotos(plan.photos, selected) : selected;
			const added = await decodePhotos(input, (n: number, count: number) => {
				notice.value = "Loading photo " + n + " of " + count;
			});
			if (plan) {
				restore(plan, added);
			} else {
				photos.value = [...photos.value, ...added];
			}
		});
	}
	function changePhoto(i: number, remove = false) {
		const items = [...photos.value];
		const item = items[i];
		if (!item) {
			return;
		}
		if (remove) {
			items.splice(i, 1);
			item.bitmap.close();
		} else if (i > 0) {
			items.splice(i, 1);
			items.splice(i - 1, 0, item);
		}
		photos.value = items;
		fileError.value = "";
	}
	return {
		project,
		composition,
		projectRevision,
		example,
		tab,
		brief,
		aspect,
		seconds,
		look,
		size,
		sound,
		backend,
		photos,
		reference,
		pending,
		loading,
		notice,
		fileError,
		setReference,
		restoreSnapshot,
		save,
		open,
		add,
		changePhoto,
	};
}
