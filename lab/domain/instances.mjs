import settings from "../../sardine.config.json" with { type: "json" };
export const { instances: labInstances, batchSize } = settings.cloudflare;
export const [defaultInstance] = Object.keys(labInstances);
if (
	!defaultInstance ||
	Object.values(labInstances).some(
		(folder) =>
			!/^[a-z][a-z0-9-]*$/.test(folder) ||
			["native", "hosted", "browser", "sardine-lab"].includes(folder),
	) ||
	new Set(Object.values(labInstances)).size !== Object.keys(labInstances).length ||
	!Number.isSafeInteger(batchSize) ||
	batchSize < 1
) {
	throw new Error("Invalid Cloudflare render settings");
}
