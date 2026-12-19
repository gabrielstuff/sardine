import { readFileSync } from "node:fs";

// The Cloudflare dev server denies Worker access to imports of cloudflare.config.ts.
// Read the public deployment fields at CLI startup so the runtime can import the same JSON.
const { cloudflare } = JSON.parse(
	readFileSync(new URL("../sardine.config.json", import.meta.url), "utf8"),
);
function deploymentField(key) {
	const value = cloudflare[key];
	if (typeof value !== "string" || !value) {
		throw new Error("Missing deployment setting: " + key);
	}
	return value;
}
export const deployment = {
	agentWorker: deploymentField("agentWorker"),
	movieWorker: deploymentField("movieWorker"),
	labWorker: deploymentField("labWorker"),
	publicLabWorker: deploymentField("publicLabWorker"),
	compatibilityDate: deploymentField("compatibilityDate"),
};
