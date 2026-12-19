import { deployment } from "../scripts/deployment-settings.mjs";
import { bindings, defineConfig, defineContainer, exports } from "cf/config";
import * as entrypoint from "./worker.ts" with { type: "cf-worker" };

const { compatibilityDate, labWorker: workerName } = deployment;
const machine = defineContainer({
	name: workerName + "-box",
	schedulingPolicy: "durable-object",
	images: { base: { buildContext: "..", dockerfile: "./Dockerfile" } },
});
export default defineConfig({
	containers: [machine],
	worker: {
		name: workerName,
		compatibilityDate,
		entrypoint,
		env: { TOKEN: bindings.secret() },
		exports: { Encoder: exports.durableObject({ storage: "sqlite", container: machine }) },
	},
});
