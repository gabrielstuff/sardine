import workersLint from "@cloudflare/oxlint-config/vite-plus";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";
import { packageStudio, buildStudio, writeLicenses } from "./scripts/package-studio.ts";
import { siteDirectory, labDevDirectory } from "./scripts/studio-site.ts";

export default defineConfig(({ mode }) => ({
	envDir: false,
	publicDir: false,
	base: "./",
	build: {
		target: "es2023",
		outDir: mode === "lab-dev" ? labDevDirectory : siteDirectory,
		emptyOutDir: true,
		rolldownOptions: {
			input: "lab.html",
			output: { entryFileNames: "lab.js", codeSplitting: false },
		},
	},
	plugins: [
		// Studio serves static files. Only the server projects need Worker types.
		!mode.startsWith("lab") && cloudflare({ types: { generate: false } }),
		{
			name: "package-studio",
			applyToEnvironment: (environment) => environment.name === "client",
			writeBundle({ dir }) {
				if (!dir) {
					throw new Error("Missing Vite output directory");
				}
				writeLicenses(dir);
				if (mode !== "lab-dev") {
					packageStudio(dir);
				}
			},
			generateBundle() {
				if (mode === "lab-dev") {
					return;
				}

				for (const [fileName, source] of Object.entries(buildStudio())) {
					this.emitFile({ type: "asset", fileName, source });
				}
			},
		},
	],
	fmt: { useTabs: true },
	lint: {
		extends: [workersLint],
		env: workersLint.env,
		ignorePatterns: workersLint.ignorePatterns,
		options: { typeAware: true, typeCheck: true },
		rules: {
			"unicorn/throw-new-error": "error",
			"no-throw-literal": "error",
			"typescript/only-throw-error": "error",
		},
		overrides: [
			{
				files: ["studio/**/*.vue"],
				globals: { defineEmits: "readonly", defineProps: "readonly", defineOptions: "readonly" },
			},
			{
				// `import * as entrypoint` lets defineConfig infer the Worker's types.
				// cf only reads the entrypoint's path and doesn't load the module.
				files: ["cloudflare.config.ts"],
				rules: { "import/no-namespace": "off" },
			},
		],
	},
}));
