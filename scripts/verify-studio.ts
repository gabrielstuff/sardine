import { workerConfig } from "./build-info.ts";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { deployment } from "./deployment-settings.ts";
import { accessBuild, accountBuild } from "./library-access.ts";
import { verifyStudioArchive } from "./package-studio.ts";
import { archiveName, siteDirectory, siteFiles } from "./studio-site.ts";

// A button deployment must publish only Studio and require no server resources.
const output = ".cloudflare/output/v1";
const worker = join(output, "workers/default");
const assets = join(worker, "assets");
assert.deepEqual(readdirSync(output).sort(), ["config.json", "workers"]);
assert.deepEqual(readdirSync(join(output, "workers")), ["default"]);
const config = workerConfig.parse(
	JSON.parse(readFileSync(join(worker, "worker.config.json"), "utf8")),
);
const access = accessBuild(process.env);
const accounts = accountBuild();
if (accounts) {
	assert.ok(config.manifest && config.env && config.exports);
	// Keep the editor renderer and agent composition schemas off the login path.
	const bundle = readFileSync(join(worker, "bundle", config.manifest.mainModule), "utf8");
	assert.doesNotMatch(bundle, /vue__server-renderer|agent\/domain\/composition\.ts/);
	// Nitro must not embed per-build UUIDs or file modification times.
	assert.doesNotMatch(bundle, /"buildId":\s*"[0-9a-f]{8}-|"mtime":\s*"\d{4}-/);
	assert.equal(config.env.ACCOUNTS.id, accounts.database);
	assert.equal(config.env.MEDIA.type, "r2");
	assert.equal(config.env.STUDIO_ORIGIN.value, accounts.studio);
	assert.equal(config.env.NUXT_OAUTH_GOOGLE_REDIRECT_URL.value, accounts.redirect);
	for (const key of [
		"NUXT_APP_SECRET",
		"NUXT_OAUTH_GOOGLE_CLIENT_ID",
		"NUXT_OAUTH_GOOGLE_CLIENT_SECRET",
	]) {
		assert.equal(config.env[key].type, "secret");
	}
	assert.equal(config.exports.AccountSnapshot.storage, "sqlite");
	if (!access) {
		assert.equal(config.env.LIBRARY, undefined);
	}
}
if (access) {
	assert.ok(config.manifest && config.env);
	assert.equal(config.name, deployment.publicLabWorker);
	assert.deepEqual(config.env.LIBRARY, {
		type: "worker",
		worker: deployment.agentWorker,
		exportName: "StudioLibrary",
	});
	assert.equal(config.env.ACCESS_ISSUER.value, access.issuer);
	assert.equal(config.env.ACCESS_AUDIENCE.value, access.audience);
	assert.equal(config.env.AGENT_ORIGIN.value, access.agent);
	assert.equal(config.env.STUDIO_ORIGIN.value, access.studio);
	assert.ok(
		readFileSync(join(worker, "bundle", config.manifest.mainModule), "utf8").includes(
			"cf-access-jwt-assertion",
		),
	);
} else if (!accounts) {
	assert.deepEqual(readdirSync(worker).sort(), ["assets", "worker.config.json"]);
	assert.deepEqual(config, {
		name: deployment.publicLabWorker,
		compatibilityDate: deployment.compatibilityDate,
	});
}

const files = Object.keys(verifyStudioArchive(siteDirectory));
assert.deepEqual(new Set(siteFiles(assets)), new Set(files));
for (const name of [...files, archiveName]) {
	assert.ok(
		readFileSync(join(assets, name)).equals(readFileSync(join(siteDirectory, name))),
		"Unexpected file content in the Cloudflare build: " + name,
	);
}
