import type { Share, Snapshot } from "../../lab/domain/contracts.ts";
import { fields } from "../../lab/domain/fields.ts";
import { librarySettings, libraryOrigin } from "../../lab/domain/library.ts";
import { readProject } from "../../lab/domain/project.ts";
import { hash } from "./hash.ts";

interface LibraryReader {
	get(key: string): Promise<{ json<T>(): Promise<T> } | null>;
	list(options: {
		prefix: string;
		limit: number;
		cursor?: string;
	}): Promise<{ objects: Array<{ key: string }>; truncated: boolean; cursor?: string }>;
}
const minute = 60_000;
const hour = minute * 60;
export const uploadLifetime = librarySettings.uploadMinutes * minute;
const itemPrefix = "library/items/";
export const itemKey = (id: string) => itemPrefix + id + ".json";
export const fileKey = (id: string, name: string | number) => "library/files/" + id + "/" + name;
export const itemPattern = /^\d{13}-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
// R2 lists keys lexicographically. Put the newest snapshots first.
export function newItemId() {
	return String(9_999_999_999_999 - Date.now()).padStart(13, "0") + "-" + crypto.randomUUID();
}

export function snapshot(id: string, input: unknown, now = Date.now()): Snapshot {
	const { name, project, video, days } = fields(input);
	if (
		!itemPattern.test(id) ||
		typeof name !== "string" ||
		!name.trim() ||
		name.length > librarySettings.maxNameLength ||
		typeof video !== "boolean" ||
		typeof days !== "number" ||
		!Number.isInteger(days) ||
		days < 1 ||
		days > librarySettings.maxDays
	) {
		throw new Error("Check the project name and retention period.");
	}
	const plan = readProject(project);
	if (new Set(plan.photos).size !== plan.photos.length) {
		throw new Error("Use unique photo names.");
	}
	return {
		id,
		name: name.trim(),
		project: plan,
		video,
		createdAt: now,
		expiresAt: now + days * 24 * hour,
	};
}

export function summary(entry: Snapshot) {
	const { id, name, createdAt, expiresAt, video, project, share } = entry;
	return {
		id,
		name,
		createdAt,
		expiresAt,
		video,
		photoCount: project.photoCount,
		aspect: project.aspect,
		seconds: project.reference?.duration ?? project.seconds,
		...(share && share.expiresAt > Date.now() ? { sharedUntil: share.expiresAt } : null),
	};
}

export async function activeItem(bucket: Pick<LibraryReader, "get">, id: string) {
	if (!itemPattern.test(id)) {
		return null;
	}
	const record = await bucket.get(itemKey(id));
	const entry = record && (await record.json<Snapshot>());
	return entry && entry.expiresAt > Date.now() ? entry : null;
}

export async function listItems(bucket: LibraryReader, cursor?: string) {
	const result = await bucket.list({ prefix: itemPrefix, limit: librarySettings.pageSize, cursor });
	const entries = await Promise.all(
		result.objects.map(({ key }) =>
			activeItem(bucket, key.slice(itemPrefix.length, -".json".length)),
		),
	);
	return {
		items: entries.filter((entry) => entry !== null).map(summary),
		...(result.truncated ? { cursor: result.cursor } : null),
	};
}

export async function issueShare(entry: Snapshot, now = Date.now()) {
	const token = crypto.randomUUID();
	const expiresAt = Math.min(now + librarySettings.shareHours * hour, entry.expiresAt);
	const share: Share = { digest: await hash(token), expiresAt };
	return { share, token, expiresAt };
}
export async function permitsShare(entry: Snapshot | null, token: string, now = Date.now()) {
	return Boolean(
		entry?.video &&
		entry.share &&
		now < entry.expiresAt &&
		now < entry.share.expiresAt &&
		entry.share.digest === (await hash(token)),
	);
}

// The operator token stays in the CLI and Worker. A Studio code cannot run jobs.
const encoder = new TextEncoder();
async function sessionContext(secret: string, host: string, origin: string, expiry: number) {
	const key = await crypto.subtle.importKey(
		"raw",
		encoder.encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign", "verify"],
	);
	const data = encoder.encode(JSON.stringify(["sardine-library-v1", host, origin, expiry]));
	return { key, data };
}

export async function issueSession(secret: string, host: string, studio: string, now = Date.now()) {
	if (!secret) {
		throw new Error("Configure the agent token.");
	}
	const expiresAt = now + librarySettings.sessionMinutes * minute;
	const { key, data } = await sessionContext(secret, host, libraryOrigin(studio), expiresAt);
	const signature = await crypto.subtle.sign("HMAC", key, data);
	const token =
		"studio." + expiresAt + "." + btoa(String.fromCharCode(...new Uint8Array(signature)));
	return { token, expiresAt };
}

export async function validSession(
	secret: string,
	host: string,
	origin: string | null,
	auth: string | null,
	now = Date.now(),
) {
	const match = /^Bearer studio\.(\d{13})\.([A-Za-z0-9+/]{43}=)$/.exec(auth ?? "");
	if (!secret || !origin || !match || Number(match[1]) <= now) {
		return false;
	}
	const { key, data } = await sessionContext(secret, host, origin, Number(match[1]));
	return crypto.subtle.verify(
		"HMAC",
		key,
		Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0)),
		data,
	);
}
