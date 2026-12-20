import { reportFailure, unavailable } from "../src/worker-errors";
import { createRemoteJWKSet, jwtVerify, errors } from "jose";
import type { JWTVerifyGetKey } from "jose";
import { accessPath, accessItems } from "../lab/domain/library.ts";

// An invalid assertion needs sign-in. A key service failure needs a retry.
const credentialErrors = new Set<unknown>([
	errors.JWTExpired.code,
	errors.JWTInvalid.code,
	errors.JWTClaimValidationFailed.code,
	errors.JWSInvalid.code,
	errors.JWSSignatureVerificationFailed.code,
	errors.JOSEAlgNotAllowed.code,
	errors.JWKSNoMatchingKey.code,
]);

// The static asset router does not forward ctx.access. Verify the signed
// assertion here before calling the private service binding.
function accessKeys(issuer: string) {
	return createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer));
}
export const privateHeaders = {
	"cache-control": "private, no-store",
	"x-content-type-options": "nosniff",
	"referrer-policy": "no-referrer",
};
export function denied(status: number) {
	return new Response(null, { status, headers: privateHeaders });
}

export function libraryRequestFor(target: URL, request: Request) {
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

type GatewayEnv = Pick<
	Env,
	"ACCESS_ISSUER" | "ACCESS_AUDIENCE" | "STUDIO_ORIGIN" | "AGENT_ORIGIN"
> & { ACCOUNTS?: D1Database; LIBRARY?: { fetch(request: Request): Promise<Response> } };
export function libraryGateway(keysFor: (issuer: string) => JWTVerifyGetKey = accessKeys) {
	let issuer: string | undefined;
	let keys: JWTVerifyGetKey | undefined;
	return async function handle(request: Request, env: GatewayEnv): Promise<Response> {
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
		const audience: unknown = env.ACCESS_AUDIENCE;
		if (!assertion || !env.ACCESS_ISSUER || typeof audience !== "string" || !audience) {
			return denied(401);
		}
		try {
			if (!keys || env.ACCESS_ISSUER !== issuer) {
				keys = keysFor(env.ACCESS_ISSUER);
				issuer = env.ACCESS_ISSUER;
			}
			const { payload } = await jwtVerify(assertion, keys, {
				issuer,
				audience,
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
		} catch (error) {
			if (error instanceof Error && "code" in error && credentialErrors.has(error.code)) {
				return denied(401);
			}
			reportFailure("access", 503, error);
			return denied(503);
		}
		if (login) {
			return new Response(null, {
				status: 303,
				headers: { ...privateHeaders, location: env.ACCOUNTS ? "/?library=operator" : "/?library" },
			});
		}
		if (!env.AGENT_ORIGIN || !env.LIBRARY) {
			return denied(503);
		}
		const target = new URL(env.AGENT_ORIGIN);
		target.pathname = "/library" + url.pathname.slice(accessItems.length);
		target.search = url.search;
		const upstream = libraryRequestFor(target, request);
		let result: Response;
		try {
			result = await env.LIBRARY.fetch(upstream);
		} catch (error) {
			result = unavailable("library", error);
		}
		const response = new Response(result.body, result);
		for (const [name, value] of Object.entries(privateHeaders)) {
			response.headers.set(name, value);
		}
		return response;
	};
}
export default { fetch: libraryGateway() };
