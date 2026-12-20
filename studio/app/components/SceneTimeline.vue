<script setup lang="ts">
import { isInput } from "../utils/file-input";
import type { Scene } from "../composables/useFilm";
import { computed, ref, watchEffect } from "vue";
import { fps } from "@lab/domain/studio.mjs";
const props = defineProps<{
	scenes: Array<Scene>;
	frame: number;
	frames: number;
	score: Float32Array | null;
	busy: boolean;
}>();
const emit = defineEmits<{ seek: [frame: number] }>();
function seek(event: Event) {
	if (isInput(event.target)) {
		emit("seek", event.target.valueAsNumber);
	}
}
const waveform = ref<HTMLCanvasElement | null>(null);
const ticks = computed(() => {
	const seconds = props.frames / fps;
	const step = seconds > 18 ? 5 : seconds > 7 ? 2 : seconds > 3 ? 1 : 0.5;
	return Array.from({ length: Math.ceil(seconds / step) }, (_, i) => i * step);
});
watchEffect(
	() => {
		const canvas = waveform.value;
		if (!canvas || !props.score) {
			return;
		}
		const ctx = canvas.getContext("2d");
		if (!ctx) {
			return;
		}
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.fillStyle = "#75c5b6";
		const chunk = props.score.length / canvas.width;
		for (let x = 0; x < canvas.width; x += 4) {
			let level = 0;
			for (let i = Math.floor(x * chunk); i < (x + 4) * chunk; i += 6) {
				level = Math.max(level, Math.abs(props.score[i] ?? 0));
			}
			const h = Math.min(canvas.height, 2 + level * canvas.height * 2.35);
			ctx.fillRect(x, (canvas.height - h) / 2, 2, h);
		}
	},
	{ flush: "post" },
);
</script>
<template>
	<section class="timeline" aria-label="Timeline">
		<header class="line">
			<h2 class="line"><UIcon name="i-lucide-panels-top-left" />Timeline</h2>
			<span id="film-info">{{ scenes.length }} {{ scenes.length === 1 ? "scene" : "scenes" }}</span>
		</header>
		<div class="tracks">
			<div class="ruler">
				<span v-for="tick in ticks" :key="tick" :style="{ left: (100 * tick * fps) / frames + '%' }"
					>{{ tick }}s</span
				>
				<input
					id="cursor"
					type="range"
					min="0"
					:max="frames - 1"
					:value="frame"
					:disabled="busy"
					aria-label="Preview frame"
					@input="seek"
				/>
			</div>
			<div id="sequence">
				<button
					v-for="(scene, i) in scenes"
					:key="scene.start"
					:disabled="busy"
					:style="{ flex: scene.length }"
					:aria-current="frame >= scene.start && frame < scene.start + scene.length"
					:aria-label="'Scene ' + (i + 1) + ' at ' + (scene.start / fps).toFixed(1) + ' seconds'"
					:title="scene.title"
					@click="emit('seek', scene.sample)"
				>
					<img :src="scene.src" alt="" />
					<span v-if="scene.length / frames > 0.055">{{ String(i + 1).padStart(2, "0") }}</span>
				</button>
			</div>
			<div class="audio-track" v-if="score">
				<canvas ref="waveform" aria-label="Soundtrack waveform" width="1600" height="50" />
			</div>
			<div class="needle" :style="{ left: (100 * frame) / frames + '%' }" />
		</div>
	</section>
</template>
