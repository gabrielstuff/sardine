import { log } from "evlog";
import { generateKeyPair, SignJWT } from "jose";
import { describe, expect, it, vi } from "vitest";
import { accessBuild } from "./library-access.ts";
import { libraryGateway } from "../studio/library-worker.ts";
import { accessItems, accessPath } from "../lab/domain/library.ts";

const { privateKey, publicKey } = await generateKeyPair("RS256");
const gateway = libraryGateway(() => async () => publicKey);
const config = {
	SARDINE_ACCESS_TEAM: "example",
	SARDINE_ACCESS_AUDIENCE: "a".repeat(64),
	SARDINE_WORKERS_SUBDOMAIN: "studio-test",
};
const configured = accessBuild(config);
if (!configured) {
	throw new Error("Missing test Access configuration");
}
const access = configured;
const env = {
	ACCESS_ISSUER: access.issuer,
	ACCESS_AUDIENCE: access.audience,
	STUDIO_ORIGIN: access.studio,
	AGENT_ORIGIN: access.agent,
};
const headers = { "x-sardine-library": "1" };

async function signed(claims = {}) {
	const token = await new SignJWT({
		email: "owner@example.com",
		type: "app",
		sub: "owner",
		iss: access.issuer,
		aud: [access.audience],
		exp: Math.floor(Date.now() / 1000) + 60,
		...claims,
	})
		.setProtectedHeader({ alg: "RS256" })
		.setIssuedAt()
		.sign(privateKey);
	return { ...headers, "cf-access-jwt-assertion": token };
}
function call(
	path: string,
	options = {},
	fetch: (request: Request) => Promise<Response> | Response = vi.fn(),
) {
	return gateway(new Request(new URL(path, access.studio), options), {
		...env,
		LIBRARY: { fetch: async (request: Request) => fetch(request) },
	});
}

describe("Studio library sign-in", () => {
	it("keeps static deployments independent and rejects incomplete settings", () => {
		expect(accessBuild({})).toBeNull();
		expect(accessBuild({ SARDINE_WORKERS_SUBDOMAIN: "demo" })).toBeNull();
		for (const key of Object.keys(config)) {
			expect(() => accessBuild({ ...config, [key]: "" })).toThrow();
		}
		expect(() => accessBuild({ ...config, SARDINE_ACCESS_TEAM: "other.example/path" })).toThrow();
	});

	it("returns the owner to Studio without exposing credentials or accepting redirects", async () => {
		const response = await call(accessPath + "?next=https://other.example", {
			headers: await signed(),
		});
		expect(response.status).toBe(303);
		expect(response.headers.get("location")).toBe("/?library");
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("rejects unverified and non-user identities before the binding", async () => {
		const fetch = vi.fn();
		for (const requestHeaders of [
			{ ...headers, "cf-access-authenticated-user-email": "owner@example.com" },
			{ ...headers, "cf-access-jwt-assertion": "invalid" },
			await signed({ aud: ["different-app"] }),
			await signed({ iss: "https://other.example" }),
			await signed({ exp: 1 }),
			await signed({ email: undefined }),
			await signed({ sub: "" }),
			await signed({ type: "org" }),
		]) {
			expect([401, 403]).toContain(
				(await call(accessItems, { headers: requestHeaders }, fetch)).status,
			);
		}
		expect(fetch).not.toHaveBeenCalled();
	});

	it("limits the origin, route and request headers", async () => {
		const auth = await signed();
		const options = { method: "DELETE", headers: auth };
		expect((await call("https://other.example" + accessItems, options)).status).toBe(404);
		expect((await call(accessItems + "/../mcp", options)).status).toBe(404);
		expect((await call(accessPath, options)).status).toBe(405);
		expect((await call(accessItems, options)).status).toBe(403);
		expect(
			(
				await call(accessItems, {
					...options,
					headers: { ...auth, origin: "https://other.example" },
				})
			).status,
		).toBe(403);
		expect(
			(
				await call(accessItems, {
					headers: { "cf-access-jwt-assertion": auth["cf-access-jwt-assertion"] },
				})
			).status,
		).toBe(403);
	});

	it("distinguishes key service failure from invalid credentials", async () => {
		const failure = new TypeError("private-provider-diagnostic");
		const gatewayWithOutage = libraryGateway(() => {
			throw failure;
		});
		const event = vi.spyOn(log, "error");
		try {
			const response = await gatewayWithOutage(
				new Request(new URL(accessPath + "?code=private-auth-code", access.studio), {
					headers: await signed(),
				}),
				env,
			);
			expect(response.status).toBe(503);
			expect(await response.text()).toBe("");
			expect(event.mock.calls).toEqual([[{ operation: "access", status: 503, kind: "type" }]]);
		} finally {
			event.mockRestore();
		}
	});

	it("keeps upstream errors and browser credentials private", async () => {
		const event = vi.spyOn(log, "error");
		try {
			const response = await call(
				accessItems,
				{ headers: { ...(await signed()), cookie: "private-cookie" } },
				vi.fn().mockRejectedValue(new Error("private diagnostic")),
			);
			expect(response.status).toBe(503);
			expect(response.headers.get("cache-control")).toContain("no-store");
			expect(await response.text()).not.toContain("private");
			expect(event.mock.calls).toEqual([[{ operation: "library", status: 503, kind: "failure" }]]);
		} finally {
			event.mockRestore();
		}
	});

	it("forwards the content and range but strips all browser credentials", async () => {
		const fetch = vi.fn((_request: Request) => new Response("stored", { status: 201 }));
		const response = await call(
			accessItems + "/snapshot/0?part=1",
			{
				method: "PUT",
				body: "abc",
				headers: {
					...(await signed()),
					cookie: "private",
					authorization: "Bearer private",
					origin: access.studio,
					"content-length": "3",
					"content-type": "image/webp",
					range: "bytes=0-2",
				},
			},
			fetch,
		);
		const [request] = fetch.mock.calls[0];
		expect(request.url).toBe(access.agent + "/library/snapshot/0?part=1");
		expect(request.method).toBe("PUT");
		expect(await request.text()).toBe("abc");
		expect(Object.fromEntries(request.headers)).toEqual({
			"content-length": "3",
			"content-type": "image/webp",
			range: "bytes=0-2",
		});
		expect(response.status).toBe(201);
		expect(response.headers.get("cache-control")).toContain("no-store");
		expect(await response.text()).toBe("stored");
	});
});
