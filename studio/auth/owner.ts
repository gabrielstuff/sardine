import { hash } from "../../agent/domain/hash.ts";

// Google subjects stay stable when a user changes email.
export const ownerKey = (subject: string) => hash("google:" + subject);
