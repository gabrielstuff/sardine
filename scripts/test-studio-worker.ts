import { z } from "zod";
import { workerConfig } from "./build-info.ts";
const libraryList = z.object({
	account: z.looseObject({ email: z.string(), login: z.string() }),
	items: z.array(z.object({ name: z.string() })),
});
type Session = NonNullable<Awaited<ReturnType<typeof login>>>;
// Use the same build the release command will upload. No production credentials.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { archiveName, siteDirectory } from "./studio-site.ts";
import { mock } from "node:test";
import { createTestServer } from "@cloudflare/test-server";
import { bindings } from "cf/config";
import { accessPath, accountItems, googleLogin, googleLogout } from "../lab/domain/library.ts";

const { env } = workerConfig.parse(
	JSON.parse(readFileSync(".cloudflare/output/v1/workers/default/worker.config.json", "utf8")),
);
const origin = "https://studio.example";
const settings = env?.ACCOUNTS
	? {
			STUDIO_ORIGIN: origin,
			NUXT_APP_SECRET: crypto.randomUUID(),
			NUXT_OAUTH_GOOGLE_CLIENT_ID: "fixture",
			NUXT_OAUTH_GOOGLE_CLIENT_SECRET: "test-only",
			NUXT_OAUTH_GOOGLE_REDIRECT_URL: origin + googleLogin,
		}
	: env?.LIBRARY
		? { STUDIO_ORIGIN: origin }
		: {};
const server = createTestServer({
	containers: false,
	remoteBindings: false,
	workers: [
		{
			projectDir: ".",
			envOverrides: Object.fromEntries(
				Object.entries(settings).map(([name, value]) => [name, bindings.text(value)]),
			),
		},
	],
});
const send = (path: string, init?: Parameters<typeof server.fetch>[1]) =>
	server.fetch(origin + path, { ...init, redirect: "manual" });

async function googleResponse(input: RequestInfo | URL, init?: RequestInit) {
	const request = new Request(input, init);
	if (request.url === "https://oauth2.googleapis.com/token") {
		const form = new URLSearchParams(await request.text());
		assert.equal(form.get("client_secret"), "test-only");
		return Response.json({ access_token: form.get("code") });
	}
	assert.equal(request.url, "https://www.googleapis.com/oauth2/v3/userinfo");
	const sub = request.headers.get("authorization")?.slice(7);
	return Response.json({ sub, email_verified: sub !== "unverified", email: "same@example.test" });
}

async function login(code: string) {
	const start = await send(googleLogin);
	assert.equal(start.status, 302);
	const next = new URL(start.headers.get("location") ?? "");
	assert.equal(next.origin, "https://accounts.google.com");
	assert.equal(next.searchParams.get("redirect_uri"), origin + googleLogin);
	assert.equal(next.searchParams.get("scope"), "openid email");
	const query = new URLSearchParams({ code, state: next.searchParams.get("state") ?? "" });
	const callback = await send(googleLogin + "?" + query, {
		headers: { cookie: start.headers.get("set-cookie")?.split(";")[0] ?? "" },
	});
	if (code === "unverified") {
		assert.match(callback.headers.get("location") ?? "", /login=failed/);
		return null;
	}
	assert.equal(callback.headers.get("location") ?? "", "/?library");
	const cookie = callback.headers.getSetCookie().find((s) => s.startsWith("__Host-sardine="));
	assert.ok(cookie);
	assert.match(cookie, /HttpOnly/i);
	assert.match(cookie, /Secure/i);
	assert.match(cookie, /SameSite=Lax/i);
	const auth = { cookie: cookie.split(";")[0], origin, "x-sardine-library": "1" };
	const list = await send(accountItems, { headers: auth });
	assert.equal(list.status, 200);
	const { account, items } = libraryList.parse(await list.json());
	assert.equal(account.email, "same@example.test");
	assert.equal(account.sub, undefined);
	assert.equal(account.owner, undefined);
	const headers = { ...auth, "x-sardine-login": account.login };
	return {
		headers,
		items,
		call: (path = "", method = "GET", body?: string | Buffer<ArrayBuffer>) =>
			send(accountItems + path, { method, headers, body }),
	};
}
async function verifyAccounts() {
	mock.method(globalThis, "fetch", googleResponse);
	assert.equal((await send(accountItems, { headers: { "x-sardine-library": "1" } })).status, 401);
	assert.equal((await send("/auth/current")).status, 404);
	const privacy = await send("/privacy");
	assert.equal(privacy.status, 200);
	assert.match(await privacy.text(), /Privacy policy/);
	assert.equal((await send(googleLogout, { method: "POST" })).status, 403);
	assert.match(
		(await send(googleLogin + "?code=test&state=wrong")).headers.get("location") ?? "",
		/login=failed/,
	);
	await login("unverified");
	const a = await login("first");
	const b = await login("second");
	assert.ok(a && b);
	assert.deepEqual(a.items, []);
	const data = {
		days: 1,
		video: true,
		project: {
			brief: "Private",
			seconds: 3,
			aspect: "16:9",
			look: "auto",
			uhd: false,
			sound: true,
			reference: null,
			photoCount: 1,
			photos: ["samples.png"],
		},
	};
	const video = "0000ftypisom1234";
	const photo = readFileSync("docs/samples.png");
	async function save(owner: Session, other: Session, name: string) {
		const created = await owner.call("", "POST", JSON.stringify({ ...data, name }));
		assert.equal(created.status, 201);
		const { id } = z.object({ id: z.string() }).parse(await created.json());
		const path = "/" + id;
		assert.equal((await other.call(path + "/0", "PUT", photo)).status, 404);
		assert.equal((await owner.call(path + "/0", "PUT", "invalid")).status, 400);
		assert.equal((await owner.call(path + "/0", "PUT", photo)).status, 204);
		assert.equal((await other.call(path + "/video", "PUT", video)).status, 404);
		assert.equal((await owner.call(path + "/video", "PUT", video)).status, 204);
		assert.equal((await owner.call(path + "/commit", "POST")).status, 200);
		const restored = await owner.call(path + "/0");
		assert.equal(restored.headers.get("content-type"), "image/png");
		assert.deepEqual(Buffer.from(await restored.arrayBuffer()), photo);
		const movie = await owner.call(path + "/video");
		assert.equal(movie.status, 200);
		assert.equal(movie.headers.get("content-length"), String(video.length));
		assert.equal(await movie.text(), video);
		return path;
	}
	const path = await save(a, b, "Only A");
	assert.deepEqual(libraryList.parse(await (await b.call()).json()).items, []);
	const secondPath = await save(b, a, "Only B");
	for (const [owner, other, ownPath, subject, name] of [
		[a, b, path, "first", "Only A"],
		[b, a, secondPath, "second", "Only B"],
	] as const) {
		const repeated = await login(subject);
		assert.ok(repeated);
		const { items } = repeated;
		assert.deepEqual(
			items.map((item) => item.name),
			[name],
		);
		for (const [suffix, method] of [
			["", "GET"],
			["/video", "GET"],
			["/video", "HEAD"],
			["/0", "GET"],
			["/0", "HEAD"],
			["/share", "POST"],
			["/share", "DELETE"],
			["/commit", "POST"],
			["", "DELETE"],
		]) {
			assert.equal((await other.call(ownPath + suffix, method)).status, 404);
		}
		assert.equal((await owner.call(ownPath)).status, 200);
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
	const { url } = z
		.object({ url: z.string() })
		.parse(await (await a.call(path + "/share", "POST")).json());
	assert.equal(await (await server.fetch(url)).text(), video);
	await a.call(path + "/share", "DELETE");
	assert.equal((await server.fetch(url)).status, 404);
	assert.equal((await a.call(path, "DELETE")).status, 204);
	assert.deepEqual(libraryList.parse(await (await a.call()).json()).items, []);
	assert.equal((await b.call(secondPath + "/video")).status, 200);
	assert.equal((await b.call(secondPath, "DELETE")).status, 204);
	assert.deepEqual(libraryList.parse(await (await b.call()).json()).items, []);
	const logout = await send(googleLogout, { method: "POST", headers: a.headers });
	assert.match(logout.headers.get("set-cookie") ?? "", /Max-Age=0|Expires=.*1970/i);
	process.stdout.write("Account isolation, Google callback, storage, sharing and logout passed.\n");
}
try {
	await server.listen();
	// Use the real static asset router and headers alongside the Worker.
	for (const [path, file] of [
		["/", "index.html"],
		["/lab", "lab.html"],
		["/" + archiveName, archiveName],
	]) {
		const response = await send(path);
		assert.equal(response.status, 200, path);
		assert.deepEqual(
			Buffer.from(await response.arrayBuffer()),
			readFileSync(siteDirectory + "/" + file),
			path,
		);
	}
	if (env?.ACCOUNTS) {
		await verifyAccounts();
	} else {
		assert.equal((await send(accountItems)).status, 404);
		assert.equal((await send(googleLogin)).status, 404);
	}
	if (env?.LIBRARY) {
		assert.equal((await send(accessPath)).status, 401);
	}
	process.stdout.write("Studio build output verified with @cloudflare/test-server.\n");
} finally {
	mock.restoreAll();
	await server.close();
}
