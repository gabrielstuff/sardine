import { libraryOrigin } from "../lab/domain/library.mjs";
import { validatePhoto } from "./domain/photo-validation.mjs";
import {
	activeItem,
	fileKey,
	itemPattern,
	listItems,
	newItemId,
	permitsShare,
	validSession,
} from "./domain/library.mjs";

const missing = () => new Response("Project unavailable or expired.", { status: 404 });

async function video(bucket, entry, request) {
	if (!entry.video) {
		return missing();
	}
	const range = request.headers.get("range");
	const key = fileKey(entry.id, "video");
	const full = !range && request.method === "GET";
	const head = full ? await bucket.get(key) : await bucket.head(key);
	if (!head) {
		return missing();
	}
	const headers = new Headers({
		"content-type": "video/mp4",
		"accept-ranges": "bytes",
		"cache-control": "private, no-store",
		"referrer-policy": "no-referrer",
		"x-content-type-options": "nosniff",
		"content-disposition": 'inline; filename="sardine.mp4"',
	});
	let offset = 0,
		end = head.size - 1;
	if (range) {
		const match = /^bytes=(\d*)-(\d*)$/.exec(range);
		if (match && !match[1]) {
			offset = Math.max(0, head.size - Number(match[2]));
		} else if (match) {
			offset = Number(match[1]);
			if (match[2]) {
				end = Math.min(end, Number(match[2]));
			}
		}
		if (!match || offset > end) {
			headers.set("content-range", "bytes */" + head.size);
			return new Response(null, { status: 416, headers });
		}
		headers.set("content-range", "bytes " + offset + "-" + end + "/" + head.size);
	}
	const length = end - offset + 1;
	headers.set("content-length", String(length));
	const init = { headers, status: range ? 206 : 200 };
	if (request.method === "HEAD") {
		return new Response(null, init);
	}
	const object = full ? head : await bucket.get(key, { range: { offset, length } });
	return object ? new Response(object.body, init) : missing();
}

export async function libraryRoute(request, bucket, itemFor, list = listItems) {
	const url = new URL(request.url);
	const [, , id, action, ...extra] = url.pathname.split("/");
	const { method } = request;
	if (extra.length) {
		return missing();
	}
	if (!id && !action) {
		if (method === "GET") {
			return Response.json(await list(bucket, url.searchParams.get("cursor") || undefined));
		}
		if (method === "POST") {
			const size = Number(request.headers.get("content-length"));
			if (!size || size > 128 * 1024) {
				return new Response("Choose a smaller project.", { status: 413 });
			}
			const key = newItemId();
			try {
				const result = await itemFor(key).begin(key, await request.json());
				if (result === false) {
					return new Response(
						"Library storage limit reached. Delete an older snapshot or contact the operator.",
						{ status: 507 },
					);
				}
			} catch {
				return new Response("Check the project and its retention period.", { status: 400 });
			}
			return Response.json({ id: key }, { status: 201 });
		}
		return missing();
	}
	if (!itemPattern.test(id)) {
		return missing();
	}
	if (method !== "GET" && method !== "HEAD") {
		return itemFor(id).fetch(request);
	}
	const entry = await activeItem(bucket, id);
	if (!entry) {
		return missing();
	}
	if (!action) {
		return Response.json({ project: entry.project });
	}
	if (action === "video") {
		return video(bucket, entry, request);
	}
	if (/^(0|[1-9]\d?)$/.test(action) && Number(action) < entry.project.photoCount) {
		const object = await bucket.get(fileKey(id, action));
		if (object) {
			// Only the upload validator sets photoType. Older objects need inspection.
			const type = object.customMetadata?.photoType;
			if (["image/jpeg", "image/png", "image/webp"].includes(type)) {
				return new Response(request.method === "HEAD" ? null : object.body, {
					headers: { "content-type": type },
				});
			}
			const bytes = new Uint8Array(await object.arrayBuffer());
			return new Response(request.method === "HEAD" ? null : bytes, {
				headers: { "content-type": validatePhoto(bytes) },
			});
		}
	}
	return missing();
}

export async function libraryRequest(request, env, itemFor) {
	const url = new URL(request.url);
	if (url.pathname.startsWith("/watch/")) {
		const [, , id, token, ...extra] = url.pathname.split("/");
		if (!token || extra.length || !["GET", "HEAD"].includes(request.method)) {
			return missing();
		}
		const entry = await activeItem(env.MEDIA, id);
		return (await permitsShare(entry, token)) ? video(env.MEDIA, entry, request) : missing();
	}
	const origin = request.headers.get("origin");
	try {
		if (!origin || libraryOrigin(origin) !== origin) {
			return missing();
		}
	} catch {
		return missing();
	}
	const headers = {
		"access-control-allow-origin": origin,
		"access-control-allow-methods": "GET, HEAD, PUT, POST, DELETE",
		"access-control-allow-headers": "Authorization, Content-Type, Range",
		vary: "Origin",
		"cache-control": "private, no-store",
		"x-content-type-options": "nosniff",
	};
	if (request.method === "OPTIONS") {
		return new Response(null, { status: 204, headers });
	}
	if (!(await validSession(env.TOKEN, url.origin, origin, request.headers.get("authorization")))) {
		return new Response("Library access expired or invalid. Get a new code.", {
			status: 401,
			headers,
		});
	}
	const result = await libraryRoute(request, env.MEDIA, itemFor);
	const response = new Response(result.body, result);
	for (const [name, value] of Object.entries(headers)) {
		response.headers.set(name, value);
	}
	return response;
}
