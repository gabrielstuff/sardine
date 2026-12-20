import { z } from "zod";
import type { WorkerRoute } from "./studio-site.ts";
import { workerRoutes } from "./build-info.ts";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { workerInventory } from "./studio-site.ts";
import { deployment } from "./deployment-settings.ts";
import { accessBuild, accountBuild } from "./library-access.ts";

const { agentWorker, labWorker, publicLabWorker } = deployment;
const names = [agentWorker, labWorker, publicLabWorker];

export function verifyDestinations(workers: Array<WorkerRoute>, subdomain: string) {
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

function git(...args: Array<string>) {
	return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function setting(key: string) {
	const value = git("config", "--local", "--get", "sardine." + key);
	if (!value) {
		throw new Error("Set sardine." + key + " in your local Git configuration");
	}
	return value;
}

function checkSource(commit: string) {
	if (git("rev-parse", "HEAD") !== commit || git("status", "--porcelain")) {
		throw new Error("Commit all source changes before release");
	}
}

export function pushAndDeploy({
	branch,
	commit,
	runGit,
	deploy,
}: {
	branch: string;
	commit: string;
	runGit: typeof git;
	deploy: () => void;
}) {
	const ref = "refs/heads/" + branch;
	runGit("push", "--set-upstream", "origin", ref + ":" + ref);
	if (runGit("ls-remote", "--exit-code", "origin", ref) !== commit + "\t" + ref) {
		throw new Error("Remote branch does not match the prepared build");
	}
	deploy();
}

function release(args: Array<string>) {
	if (args.length > 1 || (args.length === 1 && args[0] !== "--dry-run")) {
		throw new Error("Use npm run release or npm run release -- --dry-run");
	}
	const commit = git("rev-parse", "HEAD");
	const branch = git("symbolic-ref", "--short", "HEAD");
	checkSource(commit);
	const profile = setting("cloudflareProfile");
	const subdomain = setting("workersSubdomain");
	const studioEnv = {
		...process.env,
		SARDINE_WORKERS_SUBDOMAIN: subdomain,
		SARDINE_ACCOUNTS_DATABASE: git(
			"config",
			"--local",
			"--default",
			"",
			"--get",
			"sardine.accountsDatabase",
		),
		SARDINE_ACCESS_TEAM: git("config", "--local", "--default", "", "--get", "sardine.accessTeam"),
		SARDINE_ACCESS_AUDIENCE: git(
			"config",
			"--local",
			"--default",
			"",
			"--get",
			"sardine.accessAudience",
		),
	};
	const access = accessBuild(studioEnv);
	const accounts = accountBuild(studioEnv);
	const secretsFile =
		accounts && git("config", "--local", "--default", "", "--get", "sardine.studioSecretsFile");
	if (secretsFile) {
		const secrets = z
			.object({
				NUXT_APP_SECRET: z.string().min(32),
				NUXT_OAUTH_GOOGLE_CLIENT_ID: z.string().min(1),
				NUXT_OAUTH_GOOGLE_CLIENT_SECRET: z.string().min(1),
			})
			.safeParse(JSON.parse(readFileSync(secretsFile, "utf8")));
		if (!secrets.success) {
			throw new Error("Check the Studio secrets file.");
		}
	}
	const cli = resolve("node_modules/.bin/cf");
	function cloudflare(cwd: string, command: Array<string>, capture = false) {
		return execFileSync(cli, [...command, "--profile", profile], {
			cwd,
			env: cwd === "." ? studioEnv : process.env,
			encoding: "utf8",
			stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
		});
	}
	const query = (...command: Array<string>) =>
		workerRoutes.parse(JSON.parse(cloudflare(".", command, true)));
	const workers = workerInventory(query);
	verifyDestinations(workers, subdomain);
	for (const name of [agentWorker, labWorker]) {
		const secrets = query("workers", "secrets", "list", "--worker", name);
		if (!secrets.some((secret: { name: string }) => secret.name === "TOKEN")) {
			throw new Error("Missing TOKEN binding for " + name);
		}
	}
	for (const command of [
		["run", "check"],
		["test", "--", "--run"],
		["run", "studio:check-build"],
	]) {
		execFileSync("npm", command, { stdio: "inherit" });
	}
	if (access || accounts) {
		// Check the public button build first. Only the configured deployment
		// gets the authentication server.
		execFileSync("npm", ["run", "studio:check-build"], { stdio: "inherit", env: studioEnv });
	}
	const builds = new Map([
		[agentWorker, "agent"],
		[labWorker, "lab"],
		[publicLabWorker, "."],
	]);
	for (const [name, dir] of builds) {
		if (dir !== ".") {
			cloudflare(dir, ["deploy", "--dry-run"]);
		}
		const config = join(dir, ".cloudflare/output/v1/workers/default/worker.config.json");
		if (
			z.object({ name: z.string() }).parse(JSON.parse(readFileSync(config, "utf8"))).name !== name
		) {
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
				const options = dir === "." && secretsFile ? ["--secrets-file", secretsFile] : [];
				cloudflare(dir, ["deploy", "--prebuilt", "--tag", commit, ...options]);
			}
		},
	});
}

if (import.meta.main) {
	release(process.argv.slice(2));
}
