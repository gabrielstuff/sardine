import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig(({ mode }) =>
	mode === "lab"
		? {
				test: {
					include: ["lab/**/*.test.mjs", "agent/**/*.test.mjs", "scripts/**/*.test.mjs"],
					environment: "node",
				},
			}
		: { plugins: [cloudflareTest({ config: true })], test: { include: ["test/**/*.test.ts"] } },
);
