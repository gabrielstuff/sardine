import type { Bytes, Store } from "../backend.ts";
export function memoryStore(): Store {
	const records = new Map<string, Bytes>();
	return {
		async put(key, value) {
			records.set(key, typeof value === "string" ? new TextEncoder().encode(value) : value);
		},
		async read(key) {
			const bytes = records.get(key);
			if (!bytes) {
				throw new Error("Missing test data: " + key);
			}
			return bytes;
		},
		async has(key) {
			return records.has(key);
		},
	};
}
