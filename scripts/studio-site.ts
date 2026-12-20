import type { workerRoutes } from "./build-info.ts";
import type { z } from "zod";
export type WorkerRoute = z.infer<typeof workerRoutes>[number];
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";

// Stage only public assets, even if the build folder contains extra files.
export const siteDirectory = "out/sardine-lab";
export const labDevDirectory = "out/lab-dev";
const required = [
	"index.html",
	"lab.html",
	"lab.js",
	"licenses.txt",
	"mediabunny-license.txt",
	"_headers",
];
export const archiveName = "sardine-studio.zip";

export function bundleFiles(directory: string) {
	const entries = readdirSync(join(directory, "_nuxt"), { withFileTypes: true });
	if (!entries.some((entry) => entry.name.endsWith(".js"))) {
		throw new Error("Missing Nuxt client");
	}
	return entries
		.map((entry) => {
			if (!entry.isFile() || !/^[\w-][\w.-]*\.(js|woff2|css)$/.test(entry.name)) {
				throw new Error("Unexpected client asset: " + entry.name);
			}
			return "_nuxt/" + entry.name;
		})
		.sort();
}

export function siteFiles(directory: string) {
	const extras = readdirSync(directory, { withFileTypes: true }).filter((file) =>
		file.name === "_nuxt"
			? !file.isDirectory()
			: !file.isFile() || ![...required, archiveName].includes(file.name),
	);
	if (extras.length) {
		throw new Error("Unexpected public files: " + extras.map((file) => file.name).join(", "));
	}
	return [...required, ...bundleFiles(directory)];
}

export function stageStudio(destination: string) {
	for (const filename of [...siteFiles(siteDirectory), archiveName]) {
		mkdirSync(dirname(join(destination, filename)), { recursive: true });
		copyFileSync(join(siteDirectory, filename), join(destination, filename));
	}
}
export function workerInventory(query: (...command: Array<string>) => Array<WorkerRoute>) {
	const workers = [];
	for (let page = 1; ; page++) {
		const items = query("workers", "list", "--per-page", "100", "--page", String(page));
		workers.push(...items);
		if (items.length < 100) {
			return workers;
		}
	}
}
