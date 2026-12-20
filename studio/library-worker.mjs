import { createRemoteJWKSet, jwtVerify } from "jose";
import { accessPath, accessItems } from "../lab/domain/library.mjs";

// The static asset router does not forward ctx.access. Verify the signed
// assertion here before calling the private service binding.
function accessKeys(issuer) {
	return createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer));
}
export const privateHeaders = {
	"cache-control": "private, no-store",
	"x-content-type-options": "nosniff",
	"referrer-policy": "no-referrer",
};
export function denied(status) {
	return new Response(null, { status, headers: privateHeaders });
}

export function libraryRequestFor(target, request) {
	const upstream = new Request(target, request);
	// Never forward the browser's Access cookie, assertion or bearer token.
	const headerNames = [...upstream.headers.keys()];
	for (const name of headerNames) {
		if (!["content-length", "content-type", "range"].includes(name)) {
			upstream.headers.delete(name);
		}
	}

	return upstream;
}

export function libraryGateway(keysFor = accessKeys) {
	let issuer, keys;
	return async function handle(request, env) {
		const url = new URL(request.url);
		const login = url.pathname === accessPath;
		const items = url.pathname === accessItems || url.pathname.startsWith(accessItems + "/");
		if (url.origin !== env.STUDIO_ORIGIN || (!login && !items)) {
			return denied(404);
		}
		if (login && request.method !== "GET") {
			return denied(405);
		}
		// Browser mutations require both the exact origin and a non-simple header.
		if (
			items &&
			(request.headers.get("x-sardine-library") !== "1" ||
				(!["GET", "HEAD"].includes(request.method) && request.headers.get("origin") !== url.origin))
		) {
			return denied(403);
		}
		const assertion = request.headers.get("cf-access-jwt-assertion");
		if (!assertion || !env.ACCESS_ISSUER || !env.ACCESS_AUDIENCE) {
			return denied(401);
		}
		try {
			if (env.ACCESS_ISSUER !== issuer) {
				keys = keysFor(env.ACCESS_ISSUER);
				issuer = env.ACCESS_ISSUER;
			}
			const { payload } = await jwtVerify(assertion, keys, {
				issuer,
				audience: env.ACCESS_AUDIENCE,
				algorithms: ["RS256"],
				requiredClaims: ["exp", "iat", "sub", "email"],
			});
			if (
				payload.type !== "app" ||
				typeof payload.email !== "string" ||
				!payload.email ||
				!payload.sub
			) {
				return denied(403);
			}
		} catch {
			return denied(401);
		}
		if (login) {
			return new Response(null, {
				status: 303,
				headers: { ...privateHeaders, location: env.ACCOUNTS ? "/?library=operator" : "/?library" },
			});
		}
		const target = new URL(env.AGENT_ORIGIN);
		target.pathname = "/library" + url.pathname.slice(accessItems.length);
		target.search = url.search;
		const upstream = libraryRequestFor(target, request);
		const result = await env.LIBRARY.fetch(upstream);
		const response = new Response(result.body, result);
		for (const [name, value] of Object.entries(privateHeaders)) {
			response.headers.set(name, value);
		}
		return response;
	};
}
export default { fetch: libraryGateway() };
