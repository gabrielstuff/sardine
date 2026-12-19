import { readFileSync } from "node:fs";
import workersLint from "@cloudflare/oxlint-config/vite-plus";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";
import type { UserConfig } from "vite-plus";

const browserLab = {
	root: "lab/browser",
	envDir: false,
	publicDir: false,
	base: "./",
	build: {
		target: "es2023",
		outDir: "../../out/sardine-lab",
		emptyOutDir: true,
		rolldownOptions: { output: { entryFileNames: "app.js", codeSplitting: false } },
	},
	plugins: [
		{
			name: "mediabunny-license",
			generateBundle() {
				this.emitFile({
					type: "asset",
					fileName: "mediabunny-license.txt",
					source: readFileSync("node_modules/mediabunny/LICENSE"),
				});
			},
		},
	],
} satisfies UserConfig;

export default defineConfig(({ mode }) => ({
	...(mode === "lab" ? browserLab : { plugins: [cloudflare()] }),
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
