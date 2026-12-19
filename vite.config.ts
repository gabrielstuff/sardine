import { readFileSync } from "node:fs";
import workersLint from "@cloudflare/oxlint-config/vite-plus";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";
import { packageStudio } from "./scripts/package-studio.mjs";
import { siteDirectory } from "./scripts/studio-site.mjs";

export default defineConfig(({ mode }) => ({
	envDir: false,
	publicDir: false,
	base: "./",
	build: {
		target: "es2023",
		outDir: siteDirectory,
		emptyOutDir: true,
		rolldownOptions: { output: { entryFileNames: "app.js", codeSplitting: false } },
	},
	plugins: [
		// Studio serves static files. Only the server projects need Worker types.
		mode !== "lab" && cloudflare({ types: { generate: false } }),
		{
			name: "package-studio",
			writeBundle({ dir }) {
				packageStudio(dir);
			},
			generateBundle() {
				this.emitFile({
					type: "asset",
					fileName: "mediabunny-license.txt",
					source: readFileSync("node_modules/mediabunny/LICENSE"),
				});
			},
		},
	],
	fmt: { useTabs: true },
	lint: {
		extends: [workersLint],
		env: workersLint.env,
		ignorePatterns: workersLint.ignorePatterns,
		options: { typeAware: true, typeCheck: true },
		overrides: [
			{
				// `import * as entrypoint` lets defineConfig infer the Worker's types.
				// cf only reads the entrypoint's path and doesn't load the module.
				files: ["cloudflare.config.ts"],
				rules: { "import/no-namespace": "off" },
			},
			{
				// Workers Logs captures console output from the Worker.
				files: ["src/**"],
				rules: {
					"no-console": ["error", { allow: ["log", "warn", "error"] }],
				},
			},
		],
	},
}));
