import { defineOAuthGoogleEventHandler, replaceUserSession } from "#imports/server";
import { sendRedirect } from "nuxt/server";
import { ownerKey } from "../../../owner.mjs";

export default defineOAuthGoogleEventHandler({
	config: {
		scope: ["openid", "email"],
		authorizationParams: { prompt: "select_account" },
	},
	async onSuccess(event, { user }) {
		if (
			typeof user.sub !== "string" ||
			!user.sub ||
			user.email_verified !== true ||
			typeof user.email !== "string" ||
			!user.email
		) {
			return sendRedirect(event, "/?library&login=failed");
		}
		await replaceUserSession(event, {
			user: { owner: await ownerKey(user.sub), email: user.email, login: crypto.randomUUID() },
		});
		return sendRedirect(event, "/?library");
	},
	onError(event) {
		return sendRedirect(event, "/?library&login=failed");
	},
});
