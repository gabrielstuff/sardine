import { defineConfig } from "cf/config";
import { deployment } from "./scripts/deployment-settings.mjs";

// The Deploy to Cloudflare button builds Studio without server resources.
export default defineConfig({
	worker: { name: deployment.publicLabWorker, compatibilityDate: deployment.compatibilityDate },
});
