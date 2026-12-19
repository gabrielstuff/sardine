import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { zipSync } from "fflate";
import { siteFiles, archiveName } from "./studio-site.mjs";

const read = (name) => readFileSync(name, "utf8");
const git = (...args) =>
	execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

export function packageStudio(siteDirectory) {
	const file = (name) => join(siteDirectory, name);
	const { version } = JSON.parse(read("node_modules/mediabunny/package.json"));
	const notices = [
		"Sardine",
		read("LICENSE"),
		"Mediabunny " + version + " · Mozilla Public License 2.0",
		"Source https://registry.npmjs.org/mediabunny/-/mediabunny-" + version + ".tgz",
		"See mediabunny-license.txt for the licence.",
	];
	for (const family of ["dm-serif-display", "plus-jakarta-sans", "press-start-2p"]) {
		notices.push(family, read("node_modules/@fontsource/" + family + "/LICENSE"));
	}
	writeFileSync(file("licenses.txt"), notices.join("\n\n") + "\n");
	writeFileSync(file("_headers"), read("lab/browser/_headers"));

	// A fork or source archive can build without Git or a configured remote.
	const repository = "https://github.com/gabrielstuff/sardine";

	let source = repository;
	try {
		const remote = git("remote", "get-url", "origin");
		const match = /^(?:https:\/\/github\.com\/|git@github\.com:)([\w-]+\/[\w.-]+)$/.exec(remote);
		if (match && match[1].replace(/\.git$/, "") === "gabrielstuff/sardine") {
			source += "/tree/" + git("rev-parse", "HEAD");
		}
	} catch {
		// The upstream source link remains available in exported trees.
	}
	const html = read(file("index.html"))
		.replace('href="' + repository + '"', 'href="' + source + '"')
		.replace('href="' + repository + "#", 'href="' + source + "#");
	writeFileSync(file("index.html"), html);
	const unknown = readdirSync(siteDirectory).filter(
		(name) => !siteFiles.includes(name) && name !== archiveName,
	);
	if (unknown.length) {
		throw Error("Unexpected static files: " + unknown.join(", "));
	}
	const assets = Object.fromEntries(siteFiles.map((name) => [name, readFileSync(file(name))]));
	const zip = zipSync(assets, { level: 9, mtime: new Date(2000, 0, 1) });
	writeFileSync(file(archiveName), zip);
	process.stdout.write("Cloudflare upload ready · " + file(archiveName) + "\n");
}
