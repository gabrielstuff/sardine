import { deployment } from "./deployment-settings.ts";

const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const studioOrigin = (subdomain: string) =>
	"https://" + deployment.publicLabWorker + "." + subdomain + ".workers.dev";

export function accountBuild(
	{ SARDINE_ACCOUNTS_DATABASE: database, SARDINE_WORKERS_SUBDOMAIN: subdomain } = process.env,
) {
	if (!database) {
		return null;
	}
	if (
		!subdomain ||
		!label.test(subdomain) ||
		!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(database)
	) {
		throw new Error("Set the D1 database ID and Workers subdomain for Google sign-in.");
	}
	const studio = studioOrigin(subdomain);
	return { database: String(database), studio, redirect: studio + "/auth/google" };
}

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
		!audience ||
		!/^[a-f0-9]{64}$/.test(audience) ||
		!subdomain ||
		!label.test(subdomain)
	) {
		throw new Error(
			"Set the Access team name, application audience and Workers subdomain together.",
		);
	}
	const host = (name: string) => "https://" + name + "." + subdomain + ".workers.dev";
	return {
		issuer: "https://" + team + ".cloudflareaccess.com",
		audience,
		studio: studioOrigin(subdomain),
		agent: host(deployment.agentWorker),
	};
}
