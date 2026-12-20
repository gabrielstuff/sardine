import { getUserSession } from "#imports/server";
import { defineHandler } from "nuxt/server";
export default defineHandler(async (event) => {
	const { user } = await getUserSession(event);
	return { user: user ?? null };
});
