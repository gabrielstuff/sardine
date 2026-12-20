import type {} from "nitro/vite";
import { formatDate } from "compatx";
import { fileURLToPath } from "node:url";
import { defineNuxtConfig } from "nuxt/config";
import { deployment } from "../../scripts/deployment-settings.mjs";

export default defineNuxtConfig({
	compatibilityDate: formatDate(deployment.compatibilityDate),
	ssr: false,
	alias: { "@lab": fileURLToPath(new URL("../../lab", import.meta.url)) },
	// Studio serves static HTML. Only authentication and privacy need Nitro.
	experimental: { noVueServer: true },
	vite: {
		nitro: {
			services: { ssr: { entry: fileURLToPath(new URL("./unmatched.ts", import.meta.url)) } },
		},
	},
	devtools: { enabled: false },
	telemetry: false,
	modules: [["nuxt-auth-utils", { serverUtilsOnly: true }]],
	runtimeConfig: {
		session: {
			name: "__Host-sardine",
			maxAge: 86_400,
			cookie: { secure: true, httpOnly: true, sameSite: "lax", path: "/" },
		},
	},
	nitro: { preset: "cloudflare-module" },
});
