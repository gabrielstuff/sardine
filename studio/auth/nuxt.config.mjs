import { defineNuxtConfig } from "nuxt/config";
import { deployment } from "../../scripts/deployment-settings.mjs";

export default defineNuxtConfig({
	compatibilityDate: deployment.compatibilityDate,
	ssr: false,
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
