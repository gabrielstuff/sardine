import { bindings, defineConfig, defineContainer, exports } from "cf/config";
import * as entrypoint from "./worker.ts" with { type: "cf-worker" };
const machine = defineContainer({
	name: "sardine-measure-box",
	schedulingPolicy: "durable-object",
	images: { base: { dockerfile: "./Dockerfile" } },
});
export default defineConfig({
	containers: [machine],
	worker: {
		name: "sardine-measure",
		compatibilityDate: "2026-12-16",
		entrypoint,
		env: { TOKEN: bindings.secret() },
		exports: { Encoder: exports.durableObject({ storage: "sqlite", container: machine }) },
	},
});
