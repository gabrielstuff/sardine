import { defineHandler } from "nuxt/server";
export default defineHandler(async (event) => {
	await clearUserSession(event);
	return { signedOut: true };
});
