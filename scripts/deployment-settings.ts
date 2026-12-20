import settings from "../sardine.config.json" with { type: "json" };
const { cloudflare } = settings;
function deploymentField(key: keyof typeof cloudflare) {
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
