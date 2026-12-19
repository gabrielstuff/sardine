<script setup>
import { sceneIds } from "@lab/domain/render-settings.mjs";
const query = new URLSearchParams(location.search);
if (!query.has("studio") && (query.has("lab") || sceneIds.includes(location.hash.slice(1)))) {
	location.replace("/lab.html" + location.hash);
}
</script>
<template>
	<UApp :tooltip="{ delayDuration: 300 }"><FilmStudio /></UApp>
</template>
