import type { KnipConfig } from "knip";
import { sceneIds } from "./lab/domain/render-settings.ts";

// Include the commands started outside npm and the modules loaded by name.
// Knip also follows package scripts, imports, and Vite configuration.
export default {
	ignoreBinaries: ["ffmpeg", "ffprobe", "rustc"],
	workspaces: {
		".": {
			entry: [
				"renderer/{cloudflare,vite}.config.ts",
				"src/index.ts",
				"examples/shorts/join.ts",
				"{scripts,test}/**/*.test.ts",
			],
			// Local packages supply Nuxt and lint. Canvas resolves each font by filename.
			ignoreDependencies: ["@sardine/quality", "@sardine/studio", "dejavu-fonts-ttf"],
			ignoreBinaries: ["nuxt"],
		},
		agent: {
			entry: ["engine/http.ts", "test/library-smoke.ts", "test/**/*.test.ts"],
		},
		lab: {
			entry: ["browser/web.ts", "**/*.test.ts", ...sceneIds.map((id) => "scenes/" + id + ".ts")],
		},
		quality: {},
		studio: {
			entry: ["auth/nuxt.config.ts", "auth/server/routes/**/*.ts", "auth/unmatched.ts"],
			project: ["app/**/*.{ts,vue,css}", "auth/**/*.ts", "*.ts"],
			paths: { "@lab/*": ["../lab/*"] },
			// Loaded by Nuxt Icon and the nested authentication server.
			ignoreDependencies: ["@iconify-json/lucide", "nuxt-auth-utils"],
		},
	},
} satisfies KnipConfig;
