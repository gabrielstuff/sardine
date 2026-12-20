import { randomUUID } from "node:crypto";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig(({ mode }) =>
	mode === "lab"
		? {
				test: {
					include: ["lab/**/*.test.ts", "agent/**/*.test.ts", "scripts/**/*.test.ts"],
					environment: "node",
				},
			}
		: {
				plugins: [
					cloudflareTest({
						config: "./renderer/cloudflare.config.ts",
						miniflare: { bindings: { TOKEN: randomUUID() } },
					}),
				],
				test: { include: ["test/**/*.test.ts"] },
			},
);
