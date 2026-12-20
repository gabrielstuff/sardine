export function isInput(target: EventTarget | null): target is HTMLInputElement {
	return target !== null && "tagName" in target && target.tagName === "INPUT";
}

export function takeFiles(event: Event) {
	const input = event.currentTarget;
	if (!isInput(input)) {
		return [];
	}
	const selected = Array.from(input.files ?? []);
	input.value = "";
	return selected;
}
