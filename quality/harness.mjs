import { globSync } from "node:fs";
import { resolve } from "node:path";
import { ESLint } from "eslint";
import { standalone, typeAware } from "@edumapper/nuxt-harness/eslint";

// The CLI selects the Git root. Sardine has two nested Nuxt projects.
// Pin the runner to the same revision as its ESLint rules.
const runner = new URL("./src/run.js", import.meta.resolve("@edumapper/nuxt-harness/package.json"));
const { runGate } = await import(runner.href);

const scripts = globSync("**/*.{js,jsx,cjs,mjs}", {
	cwd: resolve(import.meta.dirname, "../studio"),
	exclude: ["**/node_modules/**", "**/.nuxt/**", "**/.output/**", "**/dist/**"],
});
if (scripts.length) {
	throw new Error("Use TypeScript in Studio. Check " + scripts.join(", "));
}

for (const project of ["studio", "studio/auth"]) {
	const root = resolve(import.meta.dirname, "..", project);
	const report = await runGate("fast", { root, all: true });
	for (const check of report.checks) {
		for (const finding of check.findings) {
			process.stderr.write(
				`${project}/${finding.file}:${finding.line} ${finding.rule ?? check.name} ${finding.message}\n`,
			);
		}
	}
	const eslint = new ESLint({
		cwd: root,
		overrideConfigFile: true,
		overrideConfig: [
			...(await standalone({ root })),
			...typeAware(root),
			{ files: ["**/*.vue"], rules: { "vue/block-lang": ["error", { script: { lang: "ts" } }] } },
		],
	});
	const results = await eslint.lintFiles(
		project === "studio" ? ["app/**/*.{ts,vue}"] : ["server/**/*.ts"],
	);
	const messages = (await eslint.loadFormatter("stylish")).format(results);
	if (messages) {
		process.stderr.write(messages);
	}
	if (
		!report.passed ||
		!report.files ||
		results.length !== report.files ||
		report.warnings ||
		messages
	) {
		process.exitCode = 1;
	}
	process.stdout.write(
		`nuxt-harness ${report.version} ${project} — ${report.files} files, ${results.length} typed\n`,
	);
}
