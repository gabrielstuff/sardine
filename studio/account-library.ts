import type { Account } from "./session";
import type { AccountSnapshot } from "./account-worker";
import type { snapshot } from "../agent/domain/library.mjs";
import { accountItems } from "../lab/domain/library.mjs";
import { libraryRoute } from "../agent/library-http.ts";
import { owns, listOwned, reserve } from "./account-index";
import { denied, libraryRequestFor } from "./library-worker";

export async function accountLibrary(
	request: Request,
	env: Env,
	user: Account,
	itemFor: (id: string) => DurableObjectStub<AccountSnapshot>,
) {
	const url = new URL(request.url);
	const suffix = url.pathname.slice(accountItems.length);
	const { ACCOUNTS: db, MEDIA: bucket } = env;
	if (!db || !bucket) {
		return denied(503);
	}
	const { owner } = user;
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
	const writer = (key: string) => {
		const item = itemFor(key);
		return {
			async begin(entry: ReturnType<typeof snapshot>) {
				await item.begin(entry);
				return reserve(db, owner, entry);
			},
			fetch: (input: Request) => item.fetch(input),
		};
	};
	return libraryRoute(upstream, bucket, writer, async (storage: R2Bucket, after?: string) => ({
		...(await listOwned(db, owner, storage, after)),
		account: { email: user.email, login: user.login },
	}));
}
