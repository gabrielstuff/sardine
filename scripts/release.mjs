import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { deployment } from "./deployment-settings.mjs";

const { agentWorker, labWorker, publicLabWorker } = deployment;
const names = [agentWorker, labWorker, publicLabWorker];

export function verifyDestinations(workers, subdomain) {
	if (
		new Set(names).size !== names.length ||
		![...names, subdomain].every(
			(label) => typeof label === "string" && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label),
		)
	) {
		throw new Error("Check Worker names and the local workers.dev subdomain");
	}
	for (const name of names) {
		const expected = "https://" + name + "." + subdomain + ".workers.dev";
		const route = workers.find((item) => item.name === name)?.subdomain;
		if (!route?.enabled || route.url !== expected) {
			throw new Error("Cannot verify " + expected + " on the selected profile");
		}
	}
}

function git(...args) {
	return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function setting(key) {
	const value = git("config", "--local", "--get", "sardine." + key);
	if (!value) {
		throw new Error("Set sardine." + key + " in your local Git configuration");
	}
	return value;
}

function checkSource(commit) {
	if (git("rev-parse", "HEAD") !== commit || git("status", "--porcelain")) {
		throw new Error("Commit all source changes before release");
	}
}

export function pushAndDeploy({ branch, commit, runGit, deploy }) {
	const ref = "refs/heads/" + branch;
	runGit("push", "--set-upstream", "origin", ref + ":" + ref);
	if (runGit("ls-remote", "--exit-code", "origin", ref) !== commit + "\t" + ref) {
		throw new Error("Remote branch does not match the prepared build");
	}
	deploy();
}

function release(args) {
	if (args.length > 1 || (args.length === 1 && args[0] !== "--dry-run")) {
		throw new Error("Use npm run release or npm run release -- --dry-run");
	}
	const commit = git("rev-parse", "HEAD");
	const branch = git("symbolic-ref", "--short", "HEAD");
	checkSource(commit);
	const profile = setting("cloudflareProfile");
	const subdomain = setting("workersSubdomain");
	const cli = resolve("node_modules/.bin/cf");
	function cloudflare(cwd, command, capture = false) {
		return execFileSync(cli, [...command, "--profile", profile], {
			cwd,
			encoding: "utf8",
			stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
		});
	}
	const query = (...command) => JSON.parse(cloudflare(".", command, true));
	const workers = [];
	for (let page = 1; ; page++) {
		const items = query("workers", "list", "--per-page", "100", "--page", String(page));
		workers.push(...items);
		if (
			items.length < 100 ||
			names.every((name) => workers.some((worker) => worker.name === name))
		) {
			break;
		}
	}
	verifyDestinations(workers, subdomain);
	for (const name of [agentWorker, labWorker]) {
		const secrets = query("workers", "secrets", "list", "--worker", name);
		if (!secrets.some((secret) => secret.name === "TOKEN")) {
			throw new Error("Missing TOKEN binding for " + name);
		}
	}
	const temp = mkdtempSync(join(tmpdir(), "sardine-release-"));
	try {
		const site = join(temp, publicLabWorker);
		mkdirSync(site);
		execFileSync("npm", ["run", "lab"], { stdio: "inherit" });
		for (const asset of ["index.html", "app.js", "mediabunny-license.txt"]) {
			copyFileSync(join("out/sardine-lab", asset), join(site, asset));
		}
		const builds = new Map([
			[agentWorker, "agent"],
			[labWorker, "lab"],
			[publicLabWorker, site],
		]);
		for (const [name, dir] of builds) {
			cloudflare(dir, dir === site ? ["deploy", ".", "--dry-run"] : ["deploy", "--dry-run"]);
			const config = join(dir, ".cloudflare/output/v1/workers/default/worker.config.json");
			if (JSON.parse(readFileSync(config, "utf8")).name !== name) {
				throw new Error("Unexpected build target for " + name);
			}
		}
		checkSource(commit);
		if (args.includes("--dry-run")) {
			return;
		}
		pushAndDeploy({
			branch,
			commit,
			runGit: git,
			deploy() {
				for (const dir of builds.values()) {
					cloudflare(dir, ["deploy", "--prebuilt", "--tag", commit]);
				}
			},
		});
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	release(process.argv.slice(2));
}
