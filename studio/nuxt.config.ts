import { defineNuxtConfig } from "nuxt/config";
import type { ModuleOptions as UIOptions } from "@nuxt/ui";
import type { ModuleOptions as IconOptions } from "@nuxt/icon";
import { formatDate } from "compatx";
import { fileURLToPath } from "node:url";
import { labDevDirectory } from "../scripts/studio-site.mjs";
import { deployment } from "../scripts/deployment-settings.mjs";
// Module options are normally typed by Nuxt after the first build.
const moduleOptions = {
	ui: { fonts: false, colorMode: false } satisfies UIOptions,
	icon: { provider: "none", clientBundle: { scan: true } } satisfies IconOptions,
};
export default defineNuxtConfig({
	compatibilityDate: formatDate(deployment.compatibilityDate),
	buildId: "studio",
	runtimeConfig: {
		public: {
			source: "https://github.com/gabrielstuff/sardine",
			libraryOrigin: "",
			accountOrigin: "",
		},
	},
	ssr: false,
	$development: { dir: { public: "../" + labDevDirectory } },
	devtools: { enabled: false },
	telemetry: false,
	modules: ["@nuxt/ui"],
	...moduleOptions,
	css: ["~/assets/main.css"],
	alias: { "@lab": fileURLToPath(new URL("../lab", import.meta.url)) },
	experimental: { appManifest: false, payloadExtraction: false },
	app: {
		head: {
			title: "Sardine · Video studio",
			htmlAttrs: { lang: "en", class: "dark" },
			meta: [
				{
					name: "description",
					content:
						"Make a short film from text or photos. Preview scenes and export an MP4 in your browser.",
				},
				{ name: "theme-color", content: "#171719" },
			],
			link: [{ rel: "icon", href: "data:," }],
		},
	},
});
