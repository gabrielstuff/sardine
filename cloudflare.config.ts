import { deployment } from "./scripts/deployment-settings.mjs";
import { bindings, defineConfig, defineContainer, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const { compatibilityDate, movieWorker: workerName } = deployment;

const renderer = defineContainer({
	name: workerName + "-renderer",
	schedulingPolicy: "durable-object",
	images: { base: { buildContext: ".", dockerfile: "./renderer/Dockerfile" } },
});

export default defineConfig({
	containers: [renderer],
	worker: {
		name: workerName,
		compatibilityDate,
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
