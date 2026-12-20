// Exercise the compiled Nuxt and Workers code. Only Google's two upstream
// responses are local fixtures. D1, R2 and SQLite objects run in Miniflare.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { accountItems, googleLogin, googleLogout } from "../lab/domain/library.mjs";

const worker = ".cloudflare/output/v1/workers/default";
const config = JSON.parse(readFileSync(worker + "/worker.config.json", "utf8"));
const origin = "https://studio.example";
const settings = {
	STUDIO_ORIGIN: origin,
	NUXT_APP_SECRET: crypto.randomUUID(),
	NUXT_OAUTH_GOOGLE_CLIENT_ID: "fixture",
	NUXT_OAUTH_GOOGLE_CLIENT_SECRET: "test-only",
	NUXT_OAUTH_GOOGLE_REDIRECT_URL: origin + googleLogin,
};
const { mainModule } = config.manifest;
const mf = new Miniflare({
	workers: [
		{
			config: {
				name: "studio",
				compatibilityDate: config.compatibilityDate,
				compatibilityFlags: config.compatibilityFlags,
				exports: config.exports,
				manifest: {
					mainModule,
					modules: {
						[mainModule]: {
							type: "esm",
							contents: readFileSync(worker + "/bundle/" + mainModule, "utf8"),
						},
					},
				},
				env: {
					ACCOUNTS: { type: "d1", id: "accounts" },
					MEDIA: { type: "r2", name: "media" },
					...Object.fromEntries(
						Object.entries(settings).map(([name, value]) => [name, { type: "text", value }]),
					),
				},
			},
			dev: {
				outboundService: {
					type: "fetcher",
					async handler(request) {
						if (request.url === "https://oauth2.googleapis.com/token") {
							const form = new URLSearchParams(await request.text());
							assert.equal(form.get("client_secret"), "test-only");
							return Response.json({ access_token: form.get("code") });
						}
						assert.equal(request.url, "https://www.googleapis.com/oauth2/v3/userinfo");
						const sub = request.headers.get("authorization").slice(7);
						return Response.json({
							sub,
							email_verified: sub !== "unverified",
							email: "same@example.test",
						});
					},
				},
			},
		},
	],
});
const send = (path, init) => mf.dispatchFetch(origin + path, { ...init, redirect: "manual" });
async function login(code) {
	const start = await send(googleLogin);
	assert.equal(start.status, 302);
	const next = new URL(start.headers.get("location"));
	assert.equal(next.origin, "https://accounts.google.com");
	assert.equal(next.searchParams.get("redirect_uri"), origin + googleLogin);
	assert.equal(next.searchParams.get("scope"), "openid email");
	const query = new URLSearchParams({ code, state: next.searchParams.get("state") });
	const callback = await send(googleLogin + "?" + query, {
		headers: { cookie: start.headers.get("set-cookie").split(";")[0] },
	});
	if (code === "unverified") {
		assert.match(callback.headers.get("location"), /login=failed/);
		return null;
	}
	assert.equal(callback.headers.get("location"), "/?library");
	const cookie = callback.headers.getSetCookie().find((s) => s.startsWith("__Host-sardine="));
	assert.match(cookie, /HttpOnly/i);
	assert.match(cookie, /Secure/i);
	assert.match(cookie, /SameSite=Lax/i);
	const auth = { cookie: cookie.split(";")[0], origin, "x-sardine-library": "1" };
	const list = await send(accountItems, { headers: auth });
	assert.equal(list.status, 200);
	const { account, items } = await list.json();
	assert.equal(account.email, "same@example.test");
	assert.equal(account.sub, undefined);
	const headers = { ...auth, "x-sardine-login": account.login };
	return {
		headers,
		items,
		call: (path = "", method = "GET", body) => send(accountItems + path, { method, headers, body }),
	};
}
try {
	assert.equal((await send(accountItems, { headers: { "x-sardine-library": "1" } })).status, 401);
	assert.equal((await send("/auth/current")).status, 404);
	const privacy = await send("/privacy");
	assert.equal(privacy.status, 200);
	assert.match(await privacy.text(), /Privacy policy/);
	assert.equal((await send(googleLogout, { method: "POST" })).status, 403);
	assert.match(
		(await send(googleLogin + "?code=test&state=wrong")).headers.get("location"),
		/login=failed/,
	);
	await login("unverified");
	const a = await login("first");
	const b = await login("second");
	assert.deepEqual(a.items, []);
	const data = {
		days: 1,
		name: "Only A",
		video: true,
		project: {
			brief: "Private",
			seconds: 3,
			aspect: "16:9",
			look: "auto",
			uhd: false,
			sound: true,
			reference: null,
			photoCount: 0,
			photos: [],
		},
	};
	const created = await a.call("", "POST", JSON.stringify(data));
	assert.equal(created.status, 201);
	const { id } = await created.json();
	const path = "/" + id;
	const video = "0000ftypisom1234";
	assert.equal((await b.call(path + "/video", "PUT", video)).status, 404);
	assert.equal((await a.call(path + "/video", "PUT", video)).status, 204);
	assert.equal((await a.call(path + "/commit", "POST")).status, 200);
	assert.equal((await a.call(path + "/video")).status, 200);
	assert.equal((await (await a.call()).json()).items.length, 1);
	assert.equal((await login("first")).items[0].name, "Only A");
	assert.deepEqual((await (await b.call()).json()).items, []);
	for (const [suffix, method] of [
		["", "GET"],
		["/video", "GET"],
		["/video", "HEAD"],
		["/0", "GET"],
		["/share", "POST"],
		["/share", "DELETE"],
		["/commit", "POST"],
		["", "DELETE"],
	]) {
		assert.equal((await b.call(path + suffix, method)).status, 404);
	}
	const crossTab = { ...a.headers, cookie: b.headers.cookie };
	assert.equal(
		(await send(accountItems, { method: "POST", headers: crossTab, body: JSON.stringify(data) }))
			.status,
		401,
	);
	assert.equal(
		(
			await send(accountItems + path, {
				method: "DELETE",
				headers: { ...a.headers, origin: "https://other.example" },
			})
		).status,
		403,
	);
	const { url } = await (await a.call(path + "/share", "POST")).json();
	assert.equal(await (await mf.dispatchFetch(url)).text(), video);
	await a.call(path + "/share", "DELETE");
	assert.equal((await mf.dispatchFetch(url)).status, 404);
	assert.equal((await a.call(path, "DELETE")).status, 204);
	assert.deepEqual((await (await a.call()).json()).items, []);
	const logout = await send(googleLogout, { method: "POST", headers: a.headers });
	assert.match(logout.headers.get("set-cookie"), /Max-Age=0|Expires=.*1970/i);
	process.stdout.write("Account isolation, Google callback, storage, sharing and logout passed.\n");
} finally {
	await mf.dispose();
}
