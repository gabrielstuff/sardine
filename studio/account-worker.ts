import { isAccount } from "./session";
import { reportFailure, unavailable } from "../src/worker-errors";
import { exports } from "cloudflare:workers";
import nitro from "./auth/.output/server/index.mjs";
import { SnapshotStorage } from "../agent/snapshot-storage.mjs";
import { watchRequest } from "../agent/library-http.ts";
import { accessPath, accountItems, googleLogin, googleLogout } from "../lab/domain/library.mjs";
import operator, { denied, privateHeaders } from "./library-worker";
import { accountLibrary } from "./account-library";
import { releaseSnapshot } from "./account-index";

// The generated Nitro bundle is JavaScript. Check its Worker contract here.
const auth: StudioAuth = nitro;

export class AccountSnapshot extends SnapshotStorage {
	override async purge(id: string) {
		if (!this.env.ACCOUNTS) {
			throw new Error("Missing account database.");
		}
		await releaseSnapshot(this.env.ACCOUNTS, id);
		await super.purge(id);
	}
}

// Only account deployments export the SQLite snapshot namespace.
function isSnapshotNamespace(value: unknown): value is DurableObjectNamespace<AccountSnapshot> {
	return (
		value !== null &&
		(typeof value === "function" || typeof value === "object") &&
		"getByName" in value &&
		typeof value.getByName === "function"
	);
}
async function route(request: Request, env: Env, ctx: ExecutionContext) {
	const url = new URL(request.url);
	if (url.origin !== env.STUDIO_ORIGIN) {
		return denied(404);
	}
	const path = url.pathname;
	if (env.LIBRARY && (path === accessPath || path.startsWith(accessPath + "/"))) {
		return operator.fetch(request, env);
	}
	if (path.startsWith("/watch/")) {
		if (!env.MEDIA) {
			return denied(503);
		}
		return watchRequest(request, env.MEDIA);
	}
	if ((path === googleLogin || path === "/privacy") && request.method === "GET") {
		const response = await auth.fetch(request, env, ctx);
		if (path === googleLogin && response.headers.get("location") === "/?library&login=failed") {
			reportFailure("google", response.status);
		}
		return response;
	}
	const logout = path === googleLogout && request.method === "POST";
	if (!logout && path !== accountItems && !path.startsWith(accountItems + "/")) {
		return denied(404);
	}
	if (
		request.headers.get("x-sardine-library") !== "1" ||
		(!["GET", "HEAD"].includes(request.method) && request.headers.get("origin") !== url.origin)
	) {
		return denied(403);
	}
	if (logout) {
		return auth.fetch(request, env, ctx);
	}
	const cookie = request.headers.get("cookie");
	if (!cookie) {
		return denied(401);
	}
	// Only the Worker can call this Nitro route. Neither the subject nor the
	// session cookie is forwarded to the snapshot object.
	const session = await auth.fetch(
		new Request(url.origin + "/auth/current", { headers: { cookie } }),
		env,
		ctx,
	);
	if (!session.ok) {
		reportFailure("session", 503);
		return denied(503);
	}
	const { user } = await session.json<{ user: unknown }>();
	if (!isAccount(user)) {
		return denied(401);
	}
	const snapshots = "AccountSnapshot" in exports ? exports.AccountSnapshot : undefined;
	if (!isSnapshotNamespace(snapshots)) {
		throw new Error("Missing snapshot namespace.");
	}
	return accountLibrary(request, env, user, (id) => snapshots.getByName(id));
}
export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const result = await route(request, env, ctx).catch((error: unknown) =>
			unavailable("library", error),
		);
		const response = new Response(result.body, result);
		for (const [name, value] of Object.entries(privateHeaders)) {
			response.headers.set(name, value);
		}
		return response;
	},
} satisfies ExportedHandler<Env>;
