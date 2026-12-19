import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { deployment } from "./deployment-settings.mjs";
import { verifyStudioArchive } from "./package-studio.mjs";
import { archiveName, siteDirectory, siteFiles } from "./studio-site.mjs";

// A button deployment must publish only Studio and require no server resources.
const output = ".cloudflare/output/v1";
const worker = join(output, "workers/default");
const assets = join(worker, "assets");
assert.deepEqual(readdirSync(output).sort(), ["config.json", "workers"]);
assert.deepEqual(readdirSync(join(output, "workers")), ["default"]);
assert.deepEqual(readdirSync(worker).sort(), ["assets", "worker.config.json"]);
assert.deepEqual(JSON.parse(readFileSync(join(worker, "worker.config.json"), "utf8")), {
	name: deployment.publicLabWorker,
	compatibilityDate: deployment.compatibilityDate,
});

const files = Object.keys(verifyStudioArchive(siteDirectory));
assert.deepEqual(new Set(siteFiles(assets)), new Set(files));
for (const name of [...files, archiveName]) {
	assert.ok(
		readFileSync(join(assets, name)).equals(readFileSync(join(siteDirectory, name))),
		"Unexpected file content in the Cloudflare build: " + name,
	);
}
