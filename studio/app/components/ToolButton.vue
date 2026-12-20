<script setup lang="ts">
defineOptions({ inheritAttrs: false });
defineProps<{ text: string; icon: string; disabled?: boolean }>();
const emit = defineEmits<{ click: [event: MouseEvent] }>();
</script>
<template>
	<UTooltip :text="text">
		<UButton
			:aria-label="text"
			variant="ghost"
			color="neutral"
			:icon="icon"
			v-bind="$attrs"
			:disabled="disabled"
			@click="emit('click', $event)"
		/>
	</UTooltip>
</template>
