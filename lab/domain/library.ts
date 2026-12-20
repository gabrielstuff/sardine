import settings from "../../sardine.config.json" with { type: "json" };

export const librarySettings = settings.library;
export const accessPath = "/library-access";
export const accessItems = accessPath + "/items";

export function libraryOrigin(input: string) {
	const url = new URL(input);
	const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
	if (
		(url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
		url.username ||
		url.password ||
		url.search ||
		url.hash ||
		url.pathname !== "/"
	) {
		throw new Error("Use an HTTPS origin without a path or credentials.");
	}
	return url.origin;
}

export const accountItems = "/api/library";
export const googleLogin = "/auth/google";
export const googleLogout = "/auth/logout";
