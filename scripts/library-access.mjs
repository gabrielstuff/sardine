import { deployment } from "./deployment-settings.mjs";

const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export function accessBuild(
	{
		SARDINE_ACCESS_TEAM: team,
		SARDINE_ACCESS_AUDIENCE: audience,
		SARDINE_WORKERS_SUBDOMAIN: subdomain,
	} = process.env,
) {
	if (!team && !audience) {
		return null;
	}
	if (
		!team ||
		!label.test(team) ||
		!/^[a-f0-9]{64}$/.test(audience) ||
		!subdomain ||
		!label.test(subdomain)
	) {
		throw Error("Set the Access team name, application audience and Workers subdomain together.");
	}
	const host = (name) => "https://" + name + "." + subdomain + ".workers.dev";
	return {
		issuer: "https://" + team + ".cloudflareaccess.com",
		audience,
		studio: host(deployment.publicLabWorker),
		agent: host(deployment.agentWorker),
	};
}
