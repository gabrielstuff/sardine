import { defineOAuthGoogleEventHandler, replaceUserSession } from "#imports/server";
import { sendRedirect } from "nuxt/server";
import { ownerKey } from "~~/owner";

function verifiedProfile(value: unknown): value is { sub: string; email: string } {
	if (!value || typeof value !== "object") {
		return false;
	}
	if (!("sub" in value) || !("email" in value)) {
		return false;
	}
	if (typeof value.sub !== "string" || !value.sub) {
		return false;
	}
	if (typeof value.email !== "string" || !value.email) {
		return false;
	}
	return "email_verified" in value && value.email_verified === true;
}

export default defineOAuthGoogleEventHandler({
	config: {
		scope: ["openid", "email"],
		authorizationParams: { prompt: "select_account" },
	},
	async onSuccess(event, { user }: { user: unknown }) {
		if (!verifiedProfile(user)) {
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
