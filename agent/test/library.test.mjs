import { afterEach, expect, it, vi } from "vitest";
import { libraryOrigin, librarySettings } from "../../lab/domain/library.mjs";
import {
	activeItem,
	fileKey,
	issueSession,
	issueShare,
	itemKey,
	listItems,
	newItemId,
	permitsShare,
	snapshot,
	summary,
	uploadLifetime,
	validSession,
} from "../domain/library.mjs";
import { libraryRequest, libraryRoute } from "../library-http.ts";
import { LibraryItem } from "../library-item.mjs";
import { createCanvas } from "../engine/canvas.mjs";

vi.mock("cloudflare:workers", () => ({
	DurableObject: class {
		constructor(ctx, env) {
			this.ctx = ctx;
			this.env = env;
		}
	},
}));

const studio = "https://studio.example";
const host = "https://agent.example";
const secret = "local-library-test";
const project = {
	brief: "Private caption",
	seconds: 3,
	aspect: "16:9",
	look: "auto",
	uhd: false,
	sound: true,
	reference: null,
	photoCount: 0,
	photos: [],
};
const data = { project, name: "  Coast  ", days: 2, video: true };
// Only the container header is used during commit. These bytes test range reads.
const video = "0000ftypisom1234";

afterEach(() => {
	vi.useRealTimers();
});

it("binds a temporary Studio code to the agent, Studio origin and expiry", async () => {
	const now = Date.now();
	const { token, expiresAt } = await issueSession(secret, host, studio + "/", now);
	const auth = "Bearer " + token;
	expect(expiresAt).toBe(now + librarySettings.sessionMinutes * 60_000);
	expect(await validSession(secret, host, studio, auth, expiresAt - 1)).toBe(true);
	expect(await validSession(secret, host, studio, auth, expiresAt)).toBe(false);
	expect(await validSession(secret, studio, studio, auth, now)).toBe(false);
	expect(await validSession(secret, host, host, auth, now)).toBe(false);
	expect(await validSession("rotated", host, studio, auth, now)).toBe(false);
	await expect(issueSession("", host, studio)).rejects.toThrow();
	expect(libraryOrigin("http://localhost:3000/")).toBe("http://localhost:3000");
	for (const url of [
		"http://studio.example",
		studio + "/path",
		studio + "?token=1",
		"https://u@studio.example",
	]) {
		expect(() => libraryOrigin(url)).toThrow();
	}
});

it("validates retention, names and unique original filenames", () => {
	const id = newItemId();
	const entry = snapshot(id, data);
	expect(entry.expiresAt - entry.createdAt).toBe(data.days * 86_400_000);
	expect(entry.name).toBe("Coast");
	for (const days of [0, 1.5, librarySettings.maxDays + 1]) {
		expect(() => snapshot(id, { ...data, days })).toThrow();
	}
	expect(() => snapshot(id, { ...data, name: " " })).toThrow();
	const duplicate = { ...project, photos: ["one.jpg", "one.jpg"], photoCount: 2 };
	expect(() => snapshot(id, { ...data, project: duplicate })).toThrow(/unique/);
});

it("caps video links at retention and omits private details from summaries", async () => {
	const entry = snapshot(newItemId(), data);
	const now = entry.expiresAt - 5000;
	const { share, token } = await issueShare(entry, now);
	const shared = { ...entry, share };
	expect(share.expiresAt).toBe(entry.expiresAt);
	expect(await permitsShare(shared, token, now)).toBe(true);
	expect(await permitsShare(shared, token, entry.expiresAt)).toBe(false);
	expect(await permitsShare({ ...shared, video: false }, token, now)).toBe(false);
	expect(await permitsShare(entry, token, now)).toBe(false);
	const item = summary(shared);
	expect(item.sharedUntil).toBe(share.expiresAt);
	expect(item).not.toHaveProperty("share");
	expect(item).not.toHaveProperty("project");
});

// Keep real Request, Response and stream handling around in-memory R2 objects.
function bucket() {
	const files = new Map();
	const metadata = new Map();
	return {
		async put(key, value, options) {
			files.set(key, new Uint8Array(await new Response(value).arrayBuffer()));
			metadata.set(key, options?.customMetadata);
		},
		head(key) {
			return files.has(key) ? { size: files.get(key).length } : null;
		},
		get(key, { range } = {}) {
			const bytes = files.get(key);
			if (!bytes) {
				return null;
			}
			const response = new Response(
				range ? bytes.slice(range.offset, range.offset + range.length) : bytes,
			);
			return Object.assign(response, { size: bytes.length, customMetadata: metadata.get(key) });
		},
		delete(keys) {
			for (const key of [keys].flat()) {
				files.delete(key);
				metadata.delete(key);
			}
		},
		list({ prefix }) {
			const keys = [...files.keys()]
				.filter((key) => key.startsWith(prefix))
				.sort((a, b) => a.localeCompare(b));
			return { objects: keys.map((key) => ({ key })) };
		},
	};
}

it("lists only active snapshots, newest first, and skips expired objects", async () => {
	const media = bucket();
	const now = Date.now();
	const entries = [];
	for (const offset of [-3 * 86_400_000, -100, 0]) {
		vi.setSystemTime(now + offset);
		const entry = snapshot(newItemId(), data);
		entries.push(entry);
		await media.put(itemKey(entry.id), JSON.stringify(entry));
	}
	expect((await listItems(media)).items).toEqual([summary(entries[2]), summary(entries[1])]);
	expect(await activeItem(media, entries[0].id)).toBeNull();
	expect(await activeItem(media, "unknown")).toBeNull();
});

async function library(input = data) {
	vi.setSystemTime(Date.now());
	const env = { MEDIA: bucket(), TOKEN: secret };
	const state = new Map();
	const storage = {
		transaction: (run) => run(storage),
		get: (key) => state.get(key),
		put(key, value) {
			for (const [k, v] of Object.entries(typeof key === "string" ? { [key]: value } : key)) {
				state.set(k, v);
			}
		},
		delete: (key) => state.delete(key),
		setAlarm: (time) => state.set("alarm", time),
		deleteAlarm: () => state.delete("alarm"),
		deleteAll: () => state.clear(),
	};
	const item = new LibraryItem({ storage }, env);
	const session = await issueSession(secret, host, studio);
	const grants = { origin: studio, authorization: "Bearer " + session.token };
	function request(path, method = "GET", body, headers = grants) {
		const req = new Request(new URL(path, host), { method, headers, body });
		if (body) {
			req.headers.set("content-length", String(Buffer.byteLength(body)));
		}
		return libraryRequest(req, env, () => item);
	}
	const begin = await request("/library", "POST", JSON.stringify(input));
	expect(begin.status).toBe(201);
	const { id } = await begin.json();
	const publicRead = (url, headers = {}, method = "GET") =>
		request(url, method, undefined, headers);
	return { id, path: "/library/" + id, request, publicRead, item, state, media: env.MEDIA };
}

it("rejects invalid input without hiding reservation failures", async () => {
	const begin = vi.fn().mockRejectedValue(new Error("storage unavailable"));
	const submit = (body) =>
		libraryRoute(
			new Request(host + "/library", {
				method: "POST",
				headers: { "content-length": String(Buffer.byteLength(body)) },
				body,
			}),
			bucket(),
			() => ({ begin }),
		);
	expect((await submit("{")).status).toBe(400);
	expect((await submit(JSON.stringify({ ...data, days: 0 }))).status).toBe(400);
	expect(begin).not.toHaveBeenCalled();
	await expect(submit(JSON.stringify(data))).rejects.toThrow("storage unavailable");
	begin.mockResolvedValueOnce(false);
	expect((await submit(JSON.stringify(data))).status).toBe(507);
});

it("propagates storage errors before the commit starts", async () => {
	const { media, request, path } = await library();
	media.get = vi.fn().mockRejectedValue(new Error("read failed"));
	await expect(request(path + "/commit", "POST")).rejects.toThrow("read failed");
});

it("keeps projects private, hides unfinished uploads and deletes committed media", async () => {
	const { request, path, publicRead, media, id } = await library();
	expect((await publicRead("/library")).status).toBe(404);
	expect((await publicRead(path, { origin: studio })).status).toBe(401);
	const operator = { origin: studio, authorization: "Bearer " + secret };
	expect((await publicRead(path, operator)).status).toBe(401);
	expect((await publicRead(path, { origin: studio }, "OPTIONS")).status).toBe(204);
	expect((await request(path + "/commit", "POST")).status).toBe(400);
	expect((await request(path + "/video", "PUT", video)).status).toBe(204);
	expect((await request(path)).status).toBe(404);
	expect((await request(path + "/commit", "POST")).status).toBe(200);
	const privateRead = await request(path);
	expect(privateRead.headers.get("access-control-allow-origin")).toBe(studio);
	expect(await privateRead.json()).toEqual({ project });
	expect((await publicRead(path + "/video")).status).toBe(404);
	expect((await request(path + "/video", "PUT", video)).status).toBe(404);
	expect((await request(path, "DELETE")).status).toBe(204);
	expect(media.head(itemKey(id))).toBeNull();
	expect(media.head(fileKey(id, "video"))).toBeNull();
});

it("streams verified photos and inspects older uploads before serving them", async () => {
	const { request, path, media, id } = await library({
		...data,
		project: { ...project, photoCount: 1, photos: ["coast.png"] },
		video: false,
	});
	const png = createCanvas(8, 8).encodeSync("png");
	expect((await request(path + "/0", "PUT", png)).status).toBe(204);
	expect((await request(path + "/commit", "POST")).status).toBe(200);
	const key = fileKey(id, "0");
	const get = media.get.bind(media);
	const read = vi.fn();
	vi.spyOn(media, "get").mockImplementation((name, options) => {
		const object = get(name, options);
		if (name === key) {
			vi.spyOn(object, "arrayBuffer").mockImplementationOnce(() => {
				read();
				return new Response(object.body).arrayBuffer();
			});
		}
		return object;
	});
	const photo = await request(path + "/0");
	expect(photo.headers.get("content-type")).toBe("image/png");
	expect(Buffer.from(await photo.arrayBuffer())).toEqual(png);
	expect(read).not.toHaveBeenCalled();
	await media.put(key, png);
	expect((await request(path + "/0")).headers.get("content-type")).toBe("image/png");
	expect(read).toHaveBeenCalledOnce();
});

it("exposes only the shared MP4 and immediately invalidates rotated or revoked links", async () => {
	const { request, path, publicRead, media, id } = await library();
	await request(path + "/video", "PUT", video);
	await request(path + "/commit", "POST");
	const share = async () => (await request(path + "/share", "POST")).json();
	const first = await share();
	const { url } = await share();
	expect((await publicRead(first.url)).status).toBe(404);
	expect((await publicRead(url + "/0")).status).toBe(404);
	expect((await publicRead(url, {}, "POST")).status).toBe(404);
	expect(JSON.stringify(await activeItem(media, id))).not.toContain(url.split("/").at(-1));
	const head = vi.spyOn(media, "head");
	const response = await publicRead(url);
	expect(head).not.toHaveBeenCalled();
	expect(response.headers.get("content-length")).toBe(String(video.length));
	expect(response.headers.get("cache-control")).toContain("no-store");
	expect(response.headers.get("content-type")).toBe("video/mp4");
	expect(await response.text()).toBe(video);
	const range = await publicRead(url, { range: "bytes=4-7" });
	expect(range.status).toBe(206);
	expect(range.headers.get("content-range")).toBe("bytes 4-7/" + video.length);
	expect(await range.text()).toBe("ftyp");
	expect((await publicRead(url, { range: "bytes=99-" })).status).toBe(416);
	expect((await publicRead(url, {}, "HEAD")).body).toBeNull();
	expect((await request(path + "/share", "DELETE")).status).toBe(204);
	expect((await publicRead(url)).status).toBe(404);
	expect((await request(path + "/video")).status).toBe(200);
});

it("cleans up abandoned uploads without deleting unrelated objects", async () => {
	const { id, path, item, media, request, state } = await library();
	const deadline = Date.now() + uploadLifetime;
	await media.put("unrelated", "keep");
	await request(path + "/video", "PUT", video);
	await item.alarm();
	expect(state.get("alarm")).toBe(deadline);
	expect(media.head(fileKey(id, "video"))).toBeTruthy();
	vi.setSystemTime(deadline);
	await item.alarm();
	expect(media.head(fileKey(id, "video"))).toBeNull();
	expect(media.head("unrelated")).toBeTruthy();
	expect(state.size).toBe(0);
});

it("freezes uploads and resumes a failed index write without duplicating the snapshot", async () => {
	const { id, path, item, media, request, state } = await library();
	await request(path + "/video", "PUT", video);
	vi.spyOn(media, "put").mockRejectedValueOnce(new Error("Index unavailable"));
	expect((await request(path + "/commit", "POST")).status).toBe(503);
	expect(state.get("alarm")).toBe(Date.now() + 60_000);
	expect((await request(path + "/video", "PUT", "replacement")).status).toBe(404);
	expect(await activeItem(media, id)).toBeNull();
	vi.setSystemTime(Date.now() + 61_000);
	await item.alarm();
	const entry = await activeItem(media, id);
	expect(entry.id).toBe(id);
	expect(state.get("alarm")).toBe(entry.expiresAt);
	expect(await (await request(path + "/video")).text()).toBe(video);
	const retry = await request(path + "/commit", "POST");
	expect(await retry.json()).toEqual(summary(entry));
	expect((await listItems(media)).items).toEqual([summary(entry)]);
});

it("retries manual deletion after removing the index but failing to delete files", async () => {
	const { id, path, item, media, request, state, publicRead } = await library();
	await request(path + "/video", "PUT", video);
	await request(path + "/commit", "POST");
	const { url } = await (await request(path + "/share", "POST")).json();
	const remove = media.delete.bind(media);
	vi.spyOn(media, "delete")
		.mockImplementationOnce(remove)
		.mockRejectedValueOnce(new Error("File deletion unavailable"));
	expect((await request(path, "DELETE")).status).toBe(503);
	expect(state.get("alarm")).toBe(Date.now() + 60_000);
	expect((await publicRead(url)).status).toBe(404);
	expect(media.head(itemKey(id))).toBeNull();
	expect(media.head(fileKey(id, "video"))).toBeTruthy();
	vi.setSystemTime(Date.now() + 61_000);
	await item.alarm();
	expect(media.head(fileKey(id, "video"))).toBeNull();
	expect(state.size).toBe(0);
});

it("expires shared video before cleanup and reschedules a failed purge", async () => {
	const { id, path, item, media, request, state, publicRead } = await library();
	await request(path + "/video", "PUT", video);
	const entry = await (await request(path + "/commit", "POST")).json();
	expect(state.get("alarm")).toBe(entry.expiresAt);
	const { url, expiresAt } = await (await request(path + "/share", "POST")).json();
	vi.setSystemTime(expiresAt);
	expect((await publicRead(url)).status).toBe(404);
	expect(await activeItem(media, id)).toBeTruthy();
	vi.setSystemTime(entry.expiresAt);
	expect(await activeItem(media, id)).toBeNull();
	vi.spyOn(media, "delete").mockRejectedValueOnce(new Error("R2 unavailable"));
	await expect(item.alarm()).rejects.toThrow(/R2 unavailable/);
	expect(state.get("alarm")).toBeGreaterThan(Date.now());
	vi.setSystemTime(state.get("alarm"));
	await item.alarm();
	expect(media.head(itemKey(id))).toBeNull();
	expect(media.head(fileKey(id, "video"))).toBeNull();
	expect(state.size).toBe(0);
});
