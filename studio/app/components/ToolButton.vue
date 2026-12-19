<script setup>
defineOptions({ inheritAttrs: false });
defineProps({ text: String, icon: String });
</script>
<template>
	<UTooltip :text="text">
		<UButton :aria-label="text" variant="ghost" color="neutral" :icon="icon" v-bind="$attrs" />
	</UTooltip>
</template>
