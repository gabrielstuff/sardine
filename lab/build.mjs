import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
await mkdir("out/sardine-lab", { recursive: true });
await build({
	entryPoints: ["lab/web.mjs"],
	bundle: true,
	format: "esm",
	outfile: "out/sardine-lab/app.js",
	minify: true,
	legalComments: "eof",
	target: "es2023",
});
await copyFile("lab/site.html", "out/sardine-lab/index.html");
await copyFile("node_modules/mediabunny/LICENSE", "out/sardine-lab/mediabunny-license.txt");
