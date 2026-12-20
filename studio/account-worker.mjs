import { exports } from "cloudflare:workers";
import auth from "./auth/.output/server/index.mjs";
import { SnapshotStorage } from "../agent/snapshot-storage.mjs";
import { libraryRequest } from "../agent/library-http.mjs";
import { accessPath, accountItems, googleLogin, googleLogout } from "../lab/domain/library.mjs";
import operator, { denied, privateHeaders } from "./library-worker.mjs";
import { accountLibrary } from "./account-library.mjs";
import { releaseSnapshot } from "./account-index.mjs";

export class AccountSnapshot extends SnapshotStorage {
	async purge(id) {
		await releaseSnapshot(this.env.ACCOUNTS, id);
		await super.purge(id);
	}
}

async function route(request, env, ctx) {
	const url = new URL(request.url);
	if (url.origin !== env.STUDIO_ORIGIN) {
		return denied(404);
	}
	const path = url.pathname;
	if (env.LIBRARY && (path === accessPath || path.startsWith(accessPath + "/"))) {
		return operator.fetch(request, env);
	}
	if (path.startsWith("/watch/")) {
		return libraryRequest(request, env);
	}
	if ((path === googleLogin || path === "/privacy") && request.method === "GET") {
		return auth.fetch(request, env, ctx);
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
		return denied(503);
	}
	const { user } = await session.json();
	if (!user?.owner || !user.login) {
		return denied(401);
	}
	return accountLibrary(request, env, user, (id) => exports.AccountSnapshot.getByName(id));
}
export default {
	async fetch(request, env, ctx) {
		const result = await route(request, env, ctx);
		const response = new Response(result.body, result);
		for (const [name, value] of Object.entries(privateHeaders)) {
			response.headers.set(name, value);
		}
		return response;
	},
};
