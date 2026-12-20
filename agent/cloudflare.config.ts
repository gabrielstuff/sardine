import { deployment } from "../scripts/deployment-settings.mjs";
import { bindings, defineConfig, defineContainer, exports } from "cf/config";
import * as entrypoint from "./worker.mjs" with { type: "cf-worker" };

const { agentWorker: name, compatibilityDate } = deployment;
const machine = defineContainer({
	name: name + "-encoder",
	schedulingPolicy: "durable-object",
	images: { base: { buildContext: "..", dockerfile: "./Dockerfile" } },
});
export default defineConfig({
	containers: [machine],
	worker: {
		name,
		compatibilityDate,
		compatibilityFlags: ["nodejs_compat"],
		entrypoint,
		env: { TOKEN: bindings.secret(), MEDIA: bindings.r2() },
		exports: {
			StudioLibrary: exports.worker(),
			Encoder: exports.durableObject({ storage: "sqlite", container: machine }),
			RenderJob: exports.durableObject({ storage: "sqlite" }),
			LibraryItem: exports.durableObject({ storage: "sqlite" }),
		},
	},
});
