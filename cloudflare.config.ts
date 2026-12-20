import { bindings, defineConfig } from "cf/config";
import { deployment } from "./scripts/deployment-settings.mjs";
import { accessBuild } from "./scripts/library-access.mjs";
import * as entrypoint from "./studio/library-worker.mjs" with { type: "cf-worker" };

// The Deploy to Cloudflare button builds Studio without server resources.
const access = accessBuild();
export default defineConfig({
	worker: {
		name: deployment.publicLabWorker,
		compatibilityDate: deployment.compatibilityDate,
		...(access && {
			entrypoint,
			env: {
				LIBRARY: bindings.worker({ worker: deployment.agentWorker, exportName: "StudioLibrary" }),
				ACCESS_ISSUER: bindings.text(access.issuer),
				ACCESS_AUDIENCE: bindings.text(access.audience),
				STUDIO_ORIGIN: bindings.text(access.studio),
				AGENT_ORIGIN: bindings.text(access.agent),
			},
		}),
	},
});
