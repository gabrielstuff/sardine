import { bindings, defineConfig, exports } from "cf/config";
import { deployment } from "./scripts/deployment-settings.mjs";
import { accessBuild, accountBuild } from "./scripts/library-access.mjs";
import * as operatorWorker from "./studio/library-worker.ts" with { type: "cf-worker" };
import * as accountWorker from "./studio/account-worker.ts" with { type: "cf-worker" };

const access = accessBuild();
const accounts = accountBuild();
const studio = accounts?.studio ?? access?.studio;
// The Deploy button and the portable ZIP have no server dependencies.
const staticWorker = {
	name: deployment.publicLabWorker,
	compatibilityDate: deployment.compatibilityDate,
};
export default defineConfig({
	worker: studio
		? {
				...staticWorker,
				entrypoint: accounts ? accountWorker : operatorWorker,
				...(accounts && {
					compatibilityFlags: ["nodejs_compat"],
					exports: { AccountSnapshot: exports.durableObject({ storage: "sqlite" }) },
				}),
				env: {
					STUDIO_ORIGIN: bindings.text(studio),
					...(accounts && {
						ACCOUNTS: bindings.d1({ id: accounts.database }),
						MEDIA: bindings.r2(),
						NUXT_APP_SECRET: bindings.secret(),
						NUXT_OAUTH_GOOGLE_CLIENT_ID: bindings.secret(),
						NUXT_OAUTH_GOOGLE_CLIENT_SECRET: bindings.secret(),
						NUXT_OAUTH_GOOGLE_REDIRECT_URL: bindings.text(accounts.redirect),
					}),
					...(access && {
						LIBRARY: bindings.worker({
							worker: deployment.agentWorker,
							exportName: "StudioLibrary",
						}),
						ACCESS_ISSUER: bindings.text(access.issuer),
						ACCESS_AUDIENCE: bindings.text(access.audience),
						AGENT_ORIGIN: bindings.text(access.agent),
					}),
				},
			}
		: staticWorker,
});
