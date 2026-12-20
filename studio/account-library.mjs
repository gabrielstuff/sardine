import { accountItems } from "../lab/domain/library.mjs";
import { libraryRoute } from "../agent/library-http.mjs";
import { ownerKey, owns, listOwned, reserve } from "./account-index.mjs";
import { denied, libraryRequestFor } from "./library-worker.mjs";

export async function accountLibrary(request, env, user, itemFor) {
	const url = new URL(request.url);
	const suffix = url.pathname.slice(accountItems.length);
	const { ACCOUNTS: db, MEDIA: bucket } = env;
	const owner = await ownerKey(user.sub);
	const id = suffix.split("/")[1];
	const cursor = url.searchParams.get("cursor");
	const login = request.headers.get("x-sardine-login");
	// A tab opened before an account change cannot save to the new account.
	if ((login || suffix || cursor || request.method !== "GET") && login !== user.login) {
		return denied(401);
	}
	if (suffix && (!id || !(await owns(db, owner, id)))) {
		return denied(404);
	}
	url.pathname = "/library" + suffix;
	const upstream = libraryRequestFor(url, request);
	const writer = (key) => {
		const item = itemFor(key);
		return {
			async begin(newId, data) {
				const entry = await item.begin(newId, data);
				return reserve(db, owner, entry);
			},
			fetch: (input) => item.fetch(input),
		};
	};
	return libraryRoute(upstream, bucket, writer, async (storage, after) => ({
		...(await listOwned(db, owner, storage, after)),
		account: { email: user.email, login: user.login },
	}));
}
