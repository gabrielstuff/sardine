import { getUserSession } from "#imports/server";
import { defineHandler } from "nuxt/server";
import { ownerKey } from "../../../owner.mjs";
export default defineHandler(async (event) => {
	const { user } = await getUserSession(event);
	if (!user?.login) {
		return { user: null };
	}
	// Older sealed sessions contain the subject until their one-day expiry.
	const owner = user.owner ?? (user.sub && (await ownerKey(user.sub)));
	return { user: { owner, email: user.email, login: user.login } };
});
