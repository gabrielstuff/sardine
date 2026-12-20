import { array, boolean, number, object, optional, string, unknown } from "zod/mini";
import type { infer as Infer } from "zod/mini";

const item = object({
	id: string(),
	name: string(),
	video: boolean(),
	aspect: string(),
	seconds: number(),
	photoCount: number(),
	createdAt: number(),
	expiresAt: number(),
	sharedUntil: optional(number()),
});
const account = object({ email: string(), login: string() });
const page = object({ items: array(item), account: optional(account), cursor: optional(string()) });
const share = object({ url: string(), expiresAt: number() });
const reservation = object({ id: string() });
const snapshot = object({ project: unknown() });

export const responses = { item, page, share, reservation, snapshot };
export type LibraryItem = Infer<typeof item>;
export type ShareLink = Infer<typeof share>;
export type Account = Infer<typeof account>;
