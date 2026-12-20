<script setup lang="ts">
import { onMounted } from "vue";
import { sceneIds } from "@lab/domain/render-settings.mjs";
onMounted(() => {
	const query = new URLSearchParams(location.search);
	const lab = query.has("lab") || sceneIds.includes(location.hash.slice(1));
	if (!query.has("studio") && lab) {
		location.replace("/lab.html" + location.hash);
	}
});
</script>
<template>
	<UApp :tooltip="{ delayDuration: 300 }"><FilmStudio /></UApp>
</template>
