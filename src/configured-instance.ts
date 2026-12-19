import settings from "../sardine.config.json" with { type: "json" };

// Only named configurations can start machines. Type checking also checks
// the configured keys against the Cloudflare Container API.
const { instances } = settings.cloudflare;
export function isConfiguredInstance(value: string): value is keyof typeof instances {
	return Object.hasOwn(instances, value);
}
