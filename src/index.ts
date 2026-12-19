import { exports } from "cloudflare:workers";
import { InvalidMovie, link, ticks } from "./mp4.ts";
import type { Asset } from "./mp4.ts";
import { plan } from "./plan.ts";
import { digest, encode, identity, lanes, lookup } from "./renderer.ts";
import type { Input } from "./renderer.ts";
import { serve } from "./serve.ts";
import type { Movie } from "./serve.ts";

export { Renderer } from "./renderer.ts";

const slotFor = (id: string) => Number.parseInt(id.slice(0, 8), 16) % lanes;

async function prepare(env: Env, id: string, kind: Input, bytes: Uint8Array<ArrayBuffer>) {
	const hit = await lookup(env.MEDIA, id);
	if (hit) {
		return { asset: hit, rendered: false };
	}
	const lane = exports.Renderer.getByName("encoder-" + slotFor(id));
	const result = await lane.produce(id, kind, bytes);
	if (result.status !== 200) {
		throw new InvalidMovie(
			result.status === 422 ? "Cannot encode input" : "Renderer unavailable. Retry the request",
			result.status,
		);
	}
	return result;
}

async function movie(env: Env, input: unknown) {
	const spec = await plan(input);
	const assets = new Map<string, Asset>();
	const bed = spec.audio ? await lookup(env.MEDIA, spec.audio) : undefined;
	if (spec.audio && (!bed || bed.kind !== "audio" || bed.duration < spec.frames * ticks)) {
		throw new InvalidMovie("Use an existing soundtrack that covers the entire movie");
	}
	const ids = Array.from(new Set(spec.shots.map((s) => s.id)));
	let rendered = 0;
	// Reject missing footage before spending CPU on titles.
	async function resolve(id: string) {
		const bytes = spec.cards.get(id);
		if (bytes) {
			const result = await prepare(env, id, "card", bytes);
			if (result.rendered) {
				rendered++;
			}
			assets.set(id, result.asset);
		} else {
			const asset = await lookup(env.MEDIA, id);
			if (!asset || asset.kind !== "video") {
				throw new InvalidMovie("Unknown video asset");
			}
			assets.set(id, asset);
		}
	}
	for (const generated of [false, true]) {
		const queue = ids.filter((id) => spec.cards.has(id) === generated);
		// A slow lane must not stop submissions to the other three.
		const groups = Array.from({ length: lanes }, () => new Array<string>());
		for (const id of queue) {
			groups[slotFor(id)].push(id);
		}
		await Promise.all(
			groups.map(async (group) => {
				for (const id of group) {
					await resolve(id);
				}
			}),
		);
	}
	const output = link(
		spec.shots.map((s) => {
			const asset = assets.get(s.id);
			if (!asset) {
				throw new Error("Missing render result");
			}
			return { asset, frames: s.frames };
		}),
		bed,
	);
	const manifest: Movie = { ...output, header: output.header.toBase64() };
	const body = encode(JSON.stringify(manifest));
	const id = await digest(body);
	const key = "movies/" + id;
	if (!(await env.MEDIA.head(key))) {
		await env.MEDIA.put(key, body, { onlyIf: { etagDoesNotMatch: "*" } });
	}
	return Response.json({
		path: "/movies/" + id + ".mp4",
		frames: output.frames,
		samples: output.samples,
		bytes: output.bytes,
		indexBytes: body.length,
		unique: ids.length,
		rendered,
	});
}

async function read(request: Request, limit: number) {
	const length = Number(request.headers.get("Content-Length"));
	if (!Number.isSafeInteger(length) || length < 1 || length > limit) {
		throw new InvalidMovie("Send a non-empty body with Content-Length up to " + limit, 413);
	}
	return new Uint8Array(await request.arrayBuffer());
}

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const [actual, expected] = await Promise.all(
			[request.headers.get("Authorization") ?? "", "Bearer " + env.TOKEN].map((s) =>
				crypto.subtle.digest("SHA-256", encode(s)),
			),
		);
		if (!env.TOKEN || !crypto.subtle.timingSafeEqual(actual, expected)) {
			return new Response(null, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
		}
		try {
			const path = new URL(request.url).pathname;
			const match = /^\/movies\/([a-f0-9]{64})\.mp4$/.exec(path);
			if ((request.method === "GET" || request.method === "HEAD") && match) {
				return await serve(request, env.MEDIA, match[1], ctx);
			}
			if (request.method === "POST" && path === "/movies") {
				const bytes = await read(request, 64 * 1024);
				let input: unknown;
				try {
					input = JSON.parse(new TextDecoder().decode(bytes));
				} catch {
					throw new InvalidMovie("Invalid JSON");
				}
				return await movie(env, input);
			}
			if (request.method === "POST" && (path === "/assets/video" || path === "/assets/audio")) {
				const kind = path === "/assets/video" ? "video" : "audio";
				const bytes = await read(request, 16 * 1024 * 1024);
				const id = await identity(kind, bytes);
				const { asset, rendered } = await prepare(env, id, kind, bytes);
				return Response.json({
					id,
					rendered,
					seconds: asset.duration / (kind === "audio" ? 48_000 : 30),
				});
			}
			return new Response(null, { status: 404 });
		} catch (error) {
			// oxlint-disable-next-line @nkzw/no-instanceof -- Only expose our local validation errors.
			if (error instanceof InvalidMovie) {
				return Response.json({ error: error.message }, { status: error.status });
			}
			console.error({ message: "Render failed", error: String(error) });
			return Response.json({ error: "Render failed. Retry the request" }, { status: 502 });
		}
	},
} satisfies ExportedHandler<Env>;
