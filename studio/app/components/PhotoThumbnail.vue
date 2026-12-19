<script setup>
import { ref, watchEffect } from "vue";
const props = defineProps({ photo: { type: Object, required: true } });
const canvas = ref(null);
watchEffect(
	() => {
		const { bitmap } = props.photo;
		const { width, height } = canvas.value;
		const scale = Math.max(width / bitmap.width, height / bitmap.height);
		const w = bitmap.width * scale,
			h = bitmap.height * scale;
		const context = canvas.value.getContext("2d");
		context.clearRect(0, 0, width, height);
		context.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h);
	},
	{ flush: "post" },
);
</script>
<template>
	<canvas ref="canvas" :aria-label="photo.name" width="200" height="144" />
</template>
