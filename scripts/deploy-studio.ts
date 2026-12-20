import { z } from "zod";
import type { WorkerRoute } from "./studio-site.ts";
import { workerRoutes } from "./build-info.ts";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { deployment } from "./deployment-settings.ts";
import { stageStudio, workerInventory } from "./studio-site.ts";

export function studioTarget(args: Array<string>) {
	const { values } = parseArgs({
		args,
		options: {
			name: { type: "string" },
			profile: { type: "string" },
			publish: { type: "boolean" },
			"update-url": { type: "string" },
		},
	});
	const { name = deployment.publicLabWorker, profile, publish, "update-url": updateURL } = values;
	if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) {
		throw new Error("Choose a Worker name with lowercase letters, digits or hyphens.");
	}
	if (publish && (!profile?.trim() || !values.name)) {
		throw new Error("Publishing requires --profile and --name. Use a named Cloudflare profile.");
	}
	return { name, profile, publish, updateURL };
}
export function checkStudioTarget(
	{ name, updateURL }: { name: string; updateURL?: string },
	workers: Array<WorkerRoute>,
) {
	const existing = workers.find((item) => item.name === name);
	if (!existing && !updateURL) {
		return;
	}
	const route = existing?.subdomain;
	if (!route?.enabled || !updateURL || route.url !== updateURL) {
		throw new Error(
			"Choose an unused name. To replace your Studio, pass its exact workers.dev origin with --update-url.",
		);
	}
}
function run(args: Array<string>) {
	const target = studioTarget(args);
	const { name, profile, publish } = target;
	const cli = resolve("node_modules/.bin/cf");
	const flags = profile ? ["--profile", profile] : [];
	execFileSync("npm", ["run", "lab"], { stdio: "inherit" });
	const temporary = mkdtempSync(join(tmpdir(), "sardine-static-"));
	try {
		const cwd = join(temporary, name);
		mkdirSync(cwd);
		stageStudio(cwd);
		const deploy = (...args: Array<string>) =>
			execFileSync(cli, ["deploy", ...args, ...flags], { cwd, stdio: "inherit" });
		deploy(".", "--dry-run");
		const config = z
			.object({ name: z.string() })
			.parse(
				JSON.parse(
					readFileSync(
						join(cwd, ".cloudflare/output/v1/workers/default/worker.config.json"),
						"utf8",
					),
				),
			);
		if (config.name !== name) {
			throw new Error("Unexpected Worker name. No changes were made.");
		}
		if (!publish) {
			process.stdout.write(
				"Preview complete. No upload. To deploy, add --publish --name YOUR_NAME --profile YOUR_PROFILE.\n",
			);
			return;
		}
		const inventory = () =>
			workerInventory((...command: Array<string>) =>
				workerRoutes.parse(
					JSON.parse(execFileSync(cli, [...command, ...flags], { cwd, encoding: "utf8" })),
				),
			);
		checkStudioTarget(target, inventory());
		deploy("--prebuilt");
		const route = inventory().find((item) => item.name === name)?.subdomain;
		if (!route?.enabled) {
			throw new Error("Deployment finished. Check the workers.dev route in Cloudflare.");
		}
		process.stdout.write("Open Studio at " + route.url + "\n");
	} finally {
		rmSync(temporary, { recursive: true, force: true });
	}
}
if (import.meta.main) {
	try {
		run(process.argv.slice(2));
	} catch (error) {
		process.stderr.write((error instanceof Error ? error.message : "Deployment failed") + "\n");
		process.exitCode = 1;
	}
}
