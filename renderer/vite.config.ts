import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

// The importer and the command-line client share the same local token.
export default defineConfig({ envDir: "..", plugins: [cloudflare()] });
