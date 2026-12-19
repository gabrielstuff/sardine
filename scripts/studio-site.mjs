import { copyFileSync } from "node:fs";
import { join } from "node:path";

// Stage only public assets, even if the build folder contains extra files.
export const siteDirectory = "out/sardine-lab";
export const siteFiles = [
	"index.html",
	"app.js",
	"licenses.txt",
	"mediabunny-license.txt",
	"_headers",
];
export const archiveName = "sardine-studio.zip";

export function stageStudio(destination) {
	for (const filename of [...siteFiles, archiveName]) {
		copyFileSync(join(siteDirectory, filename), join(destination, filename));
	}
}
export function workerInventory(query) {
	const workers = [];
	for (let page = 1; ; page++) {
		const items = query("workers", "list", "--per-page", "100", "--page", String(page));
		workers.push(...items);
		if (items.length < 100) {
			return workers;
		}
	}
}
