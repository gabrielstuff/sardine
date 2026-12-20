import { z } from "zod";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { unzipSync, zipSync } from "fflate";
import { siteFiles, archiveName, bundleFiles } from "./studio-site.ts";
import { accessBuild, accountBuild } from "./library-access.ts";

const read = (name: string) => readFileSync(name, "utf8");
const git = (...args: Array<string>) =>
	execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

function sourceUrl() {
	// A fork or source archive can build without Git or a configured remote.
	const repository = "https://github.com/gabrielstuff/sardine";

	let source = repository;
	try {
		const remote = git("remote", "get-url", "origin");
		const match = /^(?:https:\/\/github\.com\/|git@github\.com:)([\w-]+\/[\w.-]+)$/.exec(remote);
		if (match && match[1]?.replace(/\.git$/, "") === "gabrielstuff/sardine") {
			source += "/tree/" + git("rev-parse", "HEAD");
		}
	} catch {
		// The upstream source link remains available in exported trees.
	}
	return source;
}

// Both the Cloudflare build and the portable ZIP use this exact static client.
export function buildStudio() {
	const accounts = accountBuild();
	if (accounts) {
		execFileSync(process.execPath, ["node_modules/nuxt/bin/nuxt.mjs", "build", "studio/auth"], {
			stdio: "inherit",
		});
	}
	execFileSync(process.execPath, ["node_modules/nuxt/bin/nuxt.mjs", "generate", "studio"], {
		stdio: "inherit",
		env: {
			...process.env,
			NITRO_PRESET: "static",
			NUXT_PUBLIC_SOURCE: sourceUrl(),
			NUXT_PUBLIC_ACCOUNT_ORIGIN: accounts?.studio ?? "",
			NUXT_PUBLIC_LIBRARY_ORIGIN: accessBuild(process.env)?.studio ?? "",
		},
	});
	const dir = "studio/.output/public";
	// The client has no server data. Drop the build timestamp for reproducible archives.
	const html = read(join(dir, "index.html")).replace(
		/("prerenderedAt":1,"serverRendered":2\},)\d+/,
		(_, prefix) => prefix + "0",
	);
	return {
		"index.html": html,
		...Object.fromEntries(bundleFiles(dir).map((name) => [name, readFileSync(join(dir, name))])),
	};
}

export function writeLicenses(siteDirectory: string) {
	const file = (name: string) => join(siteDirectory, name);
	const { version } = z
		.object({ version: z.string() })
		.parse(JSON.parse(read("node_modules/mediabunny/package.json")));
	const notices = [
		"Sardine",
		read("LICENSE"),
		"Geist",
		read("node_modules/@fontsource-variable/geist/LICENSE"),
		"Lucide and Feather icons · https://github.com/lucide-icons/lucide/blob/main/LICENSE",
		read("studio/licenses/lucide.txt"),
		"Nuxt",
		read("node_modules/nuxt/LICENSE"),
		"Nuxt UI",
		read("node_modules/@nuxt/ui/LICENSE.md"),
		"Vue",
		read("node_modules/vue/LICENSE"),
		"Mediabunny " + version + " · Mozilla Public License 2.0",
		"Source https://registry.npmjs.org/mediabunny/-/mediabunny-" + version + ".tgz",
		"See mediabunny-license.txt for the licence.",
	];
	for (const family of ["dm-serif-display", "plus-jakarta-sans", "press-start-2p"]) {
		notices.push(family, read("node_modules/@fontsource/" + family + "/LICENSE"));
	}
	writeFileSync(file("licenses.txt"), notices.join("\n\n") + "\n");
	writeFileSync(file("mediabunny-license.txt"), readFileSync("node_modules/mediabunny/LICENSE"));
}
export function packageStudio(siteDirectory: string) {
	const file = (name: string) => join(siteDirectory, name);
	writeFileSync(
		file("lab.html"),
		read(file("lab.html")).replaceAll(
			'href="https://github.com/gabrielstuff/sardine"',
			'href="' + sourceUrl() + '"',
		),
	);
	// Authorise only the inline scripts generated for this build.
	const scripts = [...read(file("index.html")).matchAll(/<script[^>]*>([^<]+)<\/script>/g)];
	const hashes = scripts.map(
		([, body = ""]) => "'sha256-" + createHash("sha256").update(body).digest("base64") + "'",
	);
	writeFileSync(
		file("_headers"),
		read("lab/browser/_headers").replace("NUXT_HASHES", hashes.join(" ")),
	);
	const assets = Object.fromEntries(
		siteFiles(siteDirectory).map((name) => [name, readFileSync(file(name))]),
	);
	const zip = zipSync(assets, { level: 9, mtime: new Date(2000, 0, 1) });
	writeFileSync(file(archiveName), zip);
	process.stdout.write("Cloudflare upload ready · " + file(archiveName) + "\n");
}

export function verifyStudioArchive(directory: string) {
	const entries = unzipSync(readFileSync(join(directory, archiveName)));
	assert.deepEqual(new Set(Object.keys(entries)), new Set(siteFiles(directory)));
	for (const [name, data] of Object.entries(entries)) {
		assert.ok(readFileSync(join(directory, name)).equals(data), "Unexpected ZIP content: " + name);
	}
	return entries;
}
