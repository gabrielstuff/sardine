<script setup lang="ts">
import { ref, useTemplateRef, shallowRef, computed, onMounted, onBeforeUnmount, watch } from "vue";
import { takeFiles } from "../utils/file-input";
import { useStudioLocation } from "../composables/useStudioLocation";
import { useFilm, filmstrip } from "../composables/useFilm";
import { useProject, examples, photoTypes } from "../composables/useProject";
import { studio, fps, dimensions, draftFilm } from "@lab/domain/studio.ts";
const { source, accountsEnabled, query } = useStudioLocation();
const {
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
} = useProject();
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const player = useTemplateRef<HTMLVideoElement>("player");
const {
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
	resumeEditing,
	seek,
	toggle,
	render,
	cancel,
} = useFilm({ project, composition, photos, backend, canvas, player });
const projectInput = ref<HTMLInputElement | null>(null),
	originals = ref<HTMLInputElement | null>(null),
	photoInput = ref<HTMLInputElement | null>(null);
const reading = ref(false),
	libraryOpen = ref(query.has("library")),
	expanded = ref(false),
	dragging = ref(false);
const busy = computed(() => loading.value || reading.value || encoding.value);
const tabs = [
	["Story", "i-lucide-align-left"],
	["Photos", "i-lucide-images"],
	["Reference", "i-lucide-link-2"],
] as const;
const labels: Record<string, string> = {
	auto: "Auto",
	cinema: "Cinema",
	collage: "Photo collage",
	type: "Moving type",
	pixel: "8-bit",
};
const presets = shallowRef<Array<(typeof examples)[number] & { src: string }>>([]);
const sceneIndex = computed(() => scenes.value.findIndex((s) => frame.value < s.start + s.length));
function jump(step: number) {
	const scene = scenes.value[sceneIndex.value + step];
	seek(scene ? scene.sample : step < 0 ? 0 : frames.value - 1);
}
function displaySize(uhd: boolean) {
	const { width, height } = dimensions(aspect.value, uhd);
	return (Math.max(width, height) === 3840 ? "4K · " : "") + width + " × " + height;
}
function timecode(index: number) {
	return [Math.floor(index / fps / 60), Math.floor(index / fps) % 60, index % fps]
		.map((value) => String(value).padStart(2, "0"))
		.join(":");
}
function keyboard(event: KeyboardEvent) {
	if (libraryOpen.value) {
		return;
	}
	if (event.key === "Escape") {
		expanded.value = false;
	}
	const editing = !busy.value && !result.value;
	if (!editing || !movie.value) {
		return;
	}
	if (document.activeElement?.closest("input,textarea,select,button,a,video,[contenteditable]")) {
		return;
	}
	if (event.code === "Space") {
		event.preventDefault();
		toggle();
	}
	if (event.key === "ArrowLeft") {
		seek(frame.value - 1);
	}
	if (event.key === "ArrowRight") {
		seek(frame.value + 1);
	}
}
function addSelected(event: Event, restore = false) {
	add(takeFiles(event), restore);
}
function startReading(value: boolean) {
	reading.value = value;
	if (value) {
		pause();
	}
}
onMounted(async () => {
	window.addEventListener("keydown", keyboard);
	await document.fonts.ready;
	presets.value = examples.map((item) => {
		const sample = draftFilm({ ...item, aspect: studio.exampleAspect });
		const [first] = filmstrip({ ...sample, shots: sample.shots.slice(0, 1) }, []);
		return { ...item, src: first?.src ?? "" };
	});
});
onBeforeUnmount(() => window.removeEventListener("keydown", keyboard));
watch([loading, libraryOpen], ([isLoading, inLibrary]) => {
	if (isLoading || inLibrary) {
		pause();
		player.value?.pause();
	}
});
watch(
	encoding,
	() => {
		expanded.value = false;
		window.scrollTo(0, 0);
	},
	{ flush: "post" },
);
</script>
<template>
	<main id="studio" :class="{ expanded }">
		<header class="topbar">
			<div class="brand line">
				<svg viewBox="0 0 42 28" width="36" aria-hidden="true">
					<path
						fill="currentColor"
						fill-rule="evenodd"
						d="M1 4Q1 2 3 3L13 10Q25 -4 41 13Q42 14 41 15Q25 32 13 18L3 25Q1 26 1 24L4 14ZM33 12a2.1 2.1 0 1 0 .01 0M15 14L25 17L21 14L25 11Z"
					/></svg
				>Sardine
			</div>
			<div class="project-name line">
				<span>/</span>
				<h1>{{ movie?.title || "Untitled film" }}</h1>
				<small v-if="example">Example</small>
			</div>
			<div class="actions line">
				<a id="studio-link" class="line" href="/lab.html" target="_blank" rel="noopener"
					>Render lab <UIcon name="i-lucide-arrow-up-right"
				/></a>
				<LibraryPanel
					v-model:open="libraryOpen"
					:editor="busy ? 'busy' : example && !result && !pending ? 'empty' : 'editing'"
					:title="movie?.title"
					:project="project"
					:photos="photos"
					:video-url="result?.url"
					:restore="restoreSnapshot"
				/>
				<ToolButton
					id="open-project"
					text="Open project"
					icon="i-lucide-folder-open"
					:disabled="busy"
					@click="projectInput?.click()"
				/>
				<ToolButton
					id="save-project"
					text="Save project"
					icon="i-lucide-save"
					:disabled="busy || !movie"
					@click="save"
				/>
				<UButton
					v-if="encoding"
					id="cancel"
					icon="i-lucide-x"
					color="neutral"
					variant="outline"
					@click="cancel"
					>Cancel export</UButton
				>
				<UButton
					v-show="!encoding"
					id="make"
					icon="i-lucide-download"
					:disabled="busy || !movie"
					@click="render"
					>Export MP4</UButton
				>
			</div>
			<input
				id="project-file"
				ref="projectInput"
				type="file"
				accept=".json,application/json"
				hidden
				@change="open"
			/>
		</header>
		<aside class="inspector">
			<div v-if="pending" id="restore" class="stack">
				<strong>Select the original photos</strong>
				<p>{{ pending.photos.join(", ") }}</p>
				<input
					id="originals"
					ref="originals"
					type="file"
					:accept="photoTypes"
					multiple
					hidden
					@change="addSelected($event, true)"
				/>
				<div class="line">
					<UButton :disabled="busy" @click="originals?.click()">Select photos</UButton
					><UButton
						color="neutral"
						variant="ghost"
						:disabled="busy"
						@click="
							pending = null;
							fileError = '';
						"
						>Cancel</UButton
					>
				</div>
			</div>
			<p v-if="fileError" id="project-error" role="alert">
				{{ fileError }} <ToolButton text="Dismiss" icon="i-lucide-x" @click="fileError = ''" />
			</p>
			<p v-if="notice" role="status">{{ notice }}</p>
			<nav aria-label="Film source">
				<button
					v-for="[name, icon] in tabs"
					:key="name"
					:aria-pressed="tab === name"
					:disabled="busy"
					@click="tab = name"
				>
					<UIcon :name="icon" />{{ name
					}}<span v-if="name === 'Photos' && photos.length">{{ photos.length }}</span>
				</button>
			</nav>
			<div class="input-panel">
				<fieldset v-show="tab === 'Story'" class="stack" :disabled="busy">
					<label for="brief">Your story</label>
					<div class="story">
						<textarea
							id="brief"
							v-model="brief"
							rows="4"
							:maxlength="studio.maxBriefLength"
							placeholder="By the Sea&#10;The tide pulls back&#10;The light lingers&#10;Under the stars"
						/>
						<div class="line hint">
							<span>One line per scene</span
							><span>{{ brief.length }} / {{ studio.maxBriefLength }}</span>
						</div>
					</div>
					<div class="preset-label">Try an example</div>
					<div class="presets">
						<button
							v-for="item in presets"
							:key="item.name"
							:aria-pressed="project.brief === item.brief && look === item.look && !photos.length"
							@click="
								brief = item.brief;
								look = item.look;
							"
						>
							<img :src="item.src" alt="" /><span>{{ item.name }}</span>
						</button>
					</div>
				</fieldset>
				<fieldset v-show="tab === 'Photos'" class="stack" :disabled="busy">
					<label for="photos">Photos · {{ photos.length }} / {{ studio.maxPhotos }}</label>
					<input
						id="photos"
						ref="photoInput"
						type="file"
						:accept="photoTypes"
						multiple
						hidden
						@change="addSelected"
					/>
					<button
						id="add-photos"
						:class="{ dragging }"
						@click="photoInput?.click()"
						@dragover.prevent="dragging = true"
						@dragleave="dragging = false"
						@drop.prevent="
							dragging = false;
							!busy && add($event.dataTransfer?.files);
						"
					>
						<UIcon name="i-lucide-image-plus" />Add or drop photos
					</button>
					<p class="hint">
						JPEG, PNG, WebP or AVIF. Choose Photo collage for a moving album. Add captions in Story.
					</p>
					<div id="pictures">
						<div v-for="(photo, i) in photos" :key="photo.name" class="thumb">
							<PhotoThumbnail :photo="photo" />
							<ToolButton
								v-if="i"
								:text="'Move left photo ' + (i + 1)"
								icon="i-lucide-arrow-left"
								@click="changePhoto(i, false)"
							/>
							<ToolButton
								:text="'Remove photo ' + (i + 1)"
								icon="i-lucide-x"
								@click="changePhoto(i, true)"
							/>
						</div>
					</div>
				</fieldset>
				<fieldset v-show="tab === 'Reference'" :disabled="loading || encoding">
					<MatchVideo :key="projectRevision" @apply="setReference" @reading="startReading" />
				</fieldset>
				<div v-if="reference" class="line match">
					<span
						>{{ reference.cuts.length + 1 }} shots · {{ reference.duration.toFixed(1) }} s ·
						{{ reference.transition }}</span
					><UButton
						id="clear-reference"
						variant="outline"
						color="neutral"
						:disabled="busy"
						@click="setReference(null)"
						>Remove</UButton
					>
				</div>
			</div>
			<fieldset class="settings" :disabled="busy">
				<h2 class="line"><UIcon name="i-lucide-sliders-horizontal" />Film settings</h2>
				<label
					>Aspect ratio<span class="control"
						><select id="shape" v-model="aspect">
							<option v-for="(_, key) in studio.formats" :key="key">{{ key }}</option></select
						><UIcon name="i-lucide-chevron-down" /></span
				></label>
				<label
					>Duration<span class="control"
						><input
							id="length"
							v-model.number="seconds"
							type="number"
							step="any"
							min="1"
							:max="studio.maxSeconds"
							aria-label="Duration in seconds"
							:disabled="!!reference"
						/><span>s</span></span
					></label
				>
				<label
					>Resolution<span class="control"
						><select id="size" v-model="size">
							<option value="hd">{{ displaySize(false) }}</option>
							<option value="uhd">{{ displaySize(true) }}</option></select
						><UIcon name="i-lucide-chevron-down" /></span
				></label>
				<label
					>Style<span class="control"
						><select id="look" v-model="look">
							<option v-for="key in studio.looks" :value="key" :key="key">
								{{ labels[key] }}
							</option></select
						><UIcon name="i-lucide-chevron-down" /></span
				></label>
				<label v-if="movie?.shots[0]?.studio.style === 'pixel'" class="wide"
					>Pixel filter<span class="control"
						><select id="backend" v-model="backend">
							<option value="auto">Auto · GPU if available</option>
							<option value="cpu">CPU</option>
							<option value="gpu">WebGL 2</option></select
						><UIcon name="i-lucide-chevron-down" /></span
				></label>
				<label class="sound line"
					><UIcon name="i-lucide-music-2" />Soundtrack<input
						id="sound"
						type="checkbox"
						v-model="sound"
				/></label>
			</fieldset>
			<footer class="privacy">
				<div class="line">
					<UIcon name="i-lucide-shield-check" />Local until you save to Library
				</div>
				<div class="line">
					<a v-if="accountsEnabled" href="/privacy" target="_blank" rel="noopener">Privacy</a
					><a :href="source" target="_blank" rel="noopener">GitHub</a
					><a :href="source + '#host-studio-on-cloudflare'" target="_blank" rel="noopener"
						>Host your own</a
					><a href="/licenses.txt" target="_blank" rel="noopener">Licences</a
					><a href="/lab.html" target="_blank" rel="noopener" class="mobile-lab">Render lab</a>
				</div>
			</footer>
		</aside>
		<section class="workspace" aria-label="Film preview">
			<div class="preview-bar line">
				<h2 class="line"><UIcon name="i-lucide-monitor-play" />Preview</h2>
				<span v-if="movie" id="dimensions"
					>{{ movie.width }} × {{ movie.height }} · {{ fps }} fps</span
				>
				<ToolButton
					:text="expanded ? 'Exit expanded preview' : 'Expand preview'"
					:icon="expanded ? 'i-lucide-minimize' : 'i-lucide-maximize'"
					:disabled="busy"
					@click="expanded = !expanded"
				/>
			</div>
			<div class="stage" :class="{ portrait: movie && movie.height >= movie.width }">
				<p v-if="error" role="alert">{{ error }}</p>
				<canvas
					v-show="movie && !result"
					ref="canvas"
					:style="{ aspectRatio: movie ? movie.width + '/' + movie.height : undefined }"
					aria-label="Film preview"
					@click="!busy && toggle()"
				/>
				<video
					v-if="result"
					ref="player"
					:src="result.url"
					controls
					playsinline
					aria-label="Finished film"
					@timeupdate="frame = Math.min(frames - 1, Math.round((player?.currentTime ?? 0) * fps))"
				/>
			</div>
			<div v-if="status" id="state" role="status">
				{{ status }}
				<progress v-if="encoding" id="export-progress" :value="frame + 1" :max="frames" />
			</div>
			<div v-if="result" class="download-row line">
				<UButton
					id="back"
					color="neutral"
					variant="ghost"
					icon="i-lucide-arrow-left"
					@click="resumeEditing"
					>Edit</UButton
				>
				<div id="links" class="line">
					<UButton
						:href="result.url"
						:download="result.name + '.mp4'"
						icon="i-lucide-download"
						external
						>Save MP4</UButton
					>
					<UButton
						:href="result.plan"
						:download="result.name + '.json'"
						color="neutral"
						variant="outline"
						external
						>Save project JSON</UButton
					>
				</div>
			</div>
			<div v-else class="transport">
				<output id="timecode">{{ timecode(frame) }} <span>/ {{ timecode(frames) }}</span></output>
				<div class="line">
					<ToolButton
						text="Previous scene"
						icon="i-lucide-skip-back"
						:disabled="busy || !movie"
						@click="jump(-1)"
					/>
					<ToolButton
						id="toggle"
						:text="playing ? 'Pause preview' : 'Play preview'"
						:icon="playing ? 'i-lucide-pause' : 'i-lucide-play'"
						:disabled="busy || !movie"
						@click="toggle"
					/>
					<ToolButton
						text="Next scene"
						icon="i-lucide-skip-forward"
						:disabled="busy || !movie"
						@click="jump(1)"
					/>
				</div>
				<ToolButton
					:text="sound ? 'Mute soundtrack' : 'Enable soundtrack'"
					:icon="sound ? 'i-lucide-volume-2' : 'i-lucide-volume-x'"
					:disabled="busy"
					@click="sound = !sound"
				/>
			</div>
			<SceneTimeline
				v-if="movie"
				:scenes="scenes"
				:score="score"
				:frame="frame"
				:frames="frames"
				:busy="busy"
				@seek="seek"
			/>
		</section>
	</main>
</template>
