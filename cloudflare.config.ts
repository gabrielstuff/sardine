import { bindings, defineConfig, defineContainer, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const renderer = defineContainer({
	name: "sardine-renderer",
	schedulingPolicy: "durable-object",
	images: { base: { dockerfile: "./renderer/Dockerfile" } },
});

export default defineConfig({
	containers: [renderer],
	worker: {
		name: "sardine",
		compatibilityDate: "2026-12-16",
		entrypoint,
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true, headSamplingRate: 0.05 },
			issues: { enabled: true },
		},
		env: {
			MEDIA: bindings.r2(),
			TOKEN: bindings.secret(),
		},
		exports: { Renderer: exports.durableObject({ storage: "sqlite", container: renderer }) },
	},
});
