import { describe, expect, it } from "vitest";
import { responses } from "../studio/app/utils/library-responses.ts";
import { isAccount } from "../studio/session.ts";
import { summary, newItemId, snapshot } from "../agent/domain/library.mjs";

describe("Studio boundary validation", () => {
	it("requires a complete session before opening an account", () => {
		const user = { login: "tab", owner: "account", email: "member@example.test" };
		expect(isAccount(user)).toBe(true);
		for (const key of Object.keys(user)) {
			for (const invalid of ["", null, 1, {}]) {
				expect(isAccount({ ...user, [key]: invalid })).toBe(false);
			}
		}
		expect(isAccount(null)).toBe(false);
	});

	it("reads real server summaries and rejects malformed library data", () => {
		const project = {
			brief: "Daybreak",
			seconds: 3,
			look: "auto",
			aspect: "9:16",
			uhd: false,
			sound: true,
			reference: null,
			photos: [],
			photoCount: 0,
		};
		const item = summary(snapshot(newItemId(), { name: "Coast", video: false, days: 1, project }));
		const page = { items: [item], account: { email: "member@example.test", login: "tab" } };
		expect(responses.page.parse(page)).toEqual(page);
		expect(
			responses.page.safeParse({ ...page, items: [{ ...item, expiresAt: "tomorrow" }] }).success,
		).toBe(false);
		expect(responses.page.safeParse({ ...page, account: { login: true } }).success).toBe(false);
		expect(responses.share.safeParse({ expiresAt: 0 }).success).toBe(false);
	});
});
