import { errorMessage } from "../lab/domain/errors.ts";
import type { Backend, Job, Store, ImageResult } from "./backend.ts";
import type { PhotoRequest } from "./domain/photos.ts";
import type { Movie } from "./domain/composition.ts";
import { unavailable } from "../src/worker-errors.ts";
import { DurableObject, WorkerEntrypoint, exports } from "cloudflare:workers";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "./tools.ts";
import { limits, sampleRate } from "./domain/composition.ts";
import { dispatchBudget, renderInstance } from "./domain/cost.ts";
import { readVoice } from "./domain/voice.ts";
import { publicStatus, runJob, saveVoice, voicePath } from "./jobs.ts";
import { photoInputs, photoPath, savePhoto } from "./domain/photos.ts";
import { librarySettings, libraryOrigin } from "../lab/domain/library.ts";
import { issueSession } from "./domain/library.ts";
import { libraryRequest, libraryRoute } from "./library-http.ts";
import { agentLibrary } from "./library-agent.ts";
export { LibraryItem } from "./library-item.ts";

const itemFor = (id: string) => exports.LibraryItem.getByName(id);

// Only the Studio service binding can invoke this entrypoint. It cannot run jobs.
export class StudioLibrary extends WorkerEntrypoint {
	async fetch(request: Request) {
		try {
			return await libraryRoute(request, this.env.MEDIA, itemFor);
		} catch (error) {
			return unavailable("library", error);
		}
	}
}

function mediaStore(bucket: R2Bucket): Store & { object(key: string): Promise<R2ObjectBody> } {
	async function object(key: string) {
		const item = await bucket.get(key);
		if (!item) {
			throw new Error("Unknown Sardine ID");
		}
		return item;
	}
	return {
		has: async (key) => Boolean(await bucket.head(key)),
		put: async (key, data) => {
			await bucket.put(key, data);
		},
		read: async (key) => new Uint8Array(await (await object(key)).arrayBuffer()),
		object,
	};
}
async function requestEncoder(name: string, path: string, input: unknown, seconds: number) {
	const result = await exports.Encoder.getByName(name).fetch("https://encoder/" + path, {
		method: "POST",
		body: JSON.stringify(input),
		headers: { "x-seconds": String(seconds) },
	});
	if (!result.ok) {
		throw new Error((await result.text()).slice(0, 350));
	}
	return result;
}
function budgetSeconds(job: Job) {
	if (!job.budget) {
		throw new Error("Missing cloud render budget");
	}
	return job.budget.seconds;
}
function cloudBackend(env: Env): Backend {
	const store = mediaStore(env.MEDIA);
	return {
		cloud: true,
		store,
		library: agentLibrary(env.MEDIA, store, itemFor),
		location: (path: string) => "/" + path,
		async image(input, maxUsd) {
			const budget = dispatchBudget({ missing: 0, projectedComputeUsd: 0 }, maxUsd);
			return (await requestEncoder("preview", "image", input, budget.seconds)).json<ImageResult>();
		},
		async chunk(input, lane, job) {
			return new Uint8Array(
				await (
					await requestEncoder("lane-" + lane, "chunk", input, budgetSeconds(job))
				).arrayBuffer(),
			);
		},
		async assemble(movie, keys, job) {
			return new Uint8Array(
				await (
					await requestEncoder("assembly", "assemble", { movie, keys }, budgetSeconds(job))
				).arrayBuffer(),
			);
		},
		submit: (job: Job) => exports.RenderJob.getByName(job.jobId).submit(job),
		status: (id: string) => exports.RenderJob.getByName(id).status(),
	};
}

export class RenderJob extends DurableObject {
	async submit(job: Job) {
		if (await this.ctx.storage.get("job")) {
			throw new Error("Duplicate job");
		}
		await this.ctx.storage.transaction(async (storage) => {
			await storage.put("job", job);
			if (job.state === "queued") {
				await storage.setAlarm(Date.now() + 1);
			}
		});
		return job;
	}
	async status(): Promise<Job> {
		const job = await this.ctx.storage.get<Job>("job");
		if (!job) {
			throw new Error("Unknown job");
		}
		return publicStatus(job);
	}
	async alarm() {
		const job = await this.status();
		const save = (value: Job) => this.ctx.storage.put("job", value);
		if (["rendering", "assembling"].includes(job.state)) {
			await save({
				...job,
				state: "failed",
				error: "Interrupted. Submit again to use completed chunks.",
			});
			return;
		}
		await runJob(cloudBackend(this.env), job, save);
	}
}

// Stream only the photos used by this operation. The encoder has no bucket credentials.
function visualStream(store: ReturnType<typeof mediaStore>, input: PhotoRequest) {
	const ids = photoInputs(input);
	const header = JSON.stringify(input) + "\n";
	if (!ids.length) {
		return header;
	}
	const { readable, writable } = new TransformStream();
	const writer = writable.getWriter();
	async function supply() {
		try {
			await writer.write(new TextEncoder().encode(header));
			for (const id of ids) {
				const photo = await store.object(photoPath(id));
				if (photo.size > librarySettings.maxPhotoBytes) {
					await photo.body.cancel();
					throw new Error("Photo exceeds the import limit.");
				}
				const length = new Uint8Array(4);
				new DataView(length.buffer).setUint32(0, photo.size);
				await writer.write(length);
				for await (const bytes of photo.body) {
					await writer.write(bytes);
				}
			}
			await writer.close();
		} catch (error) {
			await writer.abort(error);
		}
	}
	void supply();
	return readable;
}

// Supply a length-prefixed PCM track, followed by ordered Annex B streams.
// Only the Worker can access R2. Never provide credentials to a Container.
async function assemblyStream(
	store: ReturnType<typeof mediaStore>,
	{ movie, keys }: { movie: Movie; keys: Array<string> },
) {
	const voice = movie.voice ? readVoice(await store.read(voicePath(movie.voice))) : null;
	const header = new TextEncoder().encode(
		JSON.stringify({ movie, voiceLength: voice?.length ?? 0 }) + "\n",
	);
	const { readable, writable } = new TransformStream();
	const writer = writable.getWriter();
	async function supply() {
		try {
			await writer.write(header);
			if (voice) {
				await writer.write(voice);
			}
			let total = 0;
			for (const key of keys) {
				const item = await store.object(key);
				total += item.size;
				if (total > limits.maxOutputBytes) {
					await item.body.cancel();
					throw new Error("Combined video too large");
				}
				for await (const bytes of item.body) {
					await writer.write(bytes);
				}
			}
			await writer.close();
		} catch (error) {
			await writer.abort(error);
		}
	}
	void supply();
	return readable;
}

export class Encoder extends DurableObject {
	busy = false;
	async fetch(req: Request) {
		const path = new URL(req.url).pathname;
		if (this.busy) {
			return new Response("Lane busy. Retry after the other job completes.", { status: 409 });
		}
		this.busy = true;
		const box = this.ctx.container;
		const seconds = Math.min(Number(req.headers.get("x-seconds")), limits.timeoutSeconds);
		const abort = new AbortController();
		const signal = abort.signal;
		const deadline = setTimeout(() => abort.abort(), seconds * 1000);
		try {
			if (!box) {
				throw new Error("No container binding");
			}
			if (!box.running) {
				box.start({
					image: box.images.base,
					instance: renderInstance,
					enableInternet: false,
					labels: { stage: path.slice(1), sample: crypto.randomUUID() },
				});
			}
			await box.setInactivityTimeout(seconds * 1000);
			const port = box.getTcpPort(8080);
			for (let attempt = 0; ; attempt++) {
				signal.throwIfAborted();
				try {
					const ready = await port.fetch("http://encoder/ready", { signal });
					await ready.body?.cancel();
					if (ready.ok) {
						break;
					}
				} catch {
					signal.throwIfAborted();
				}
				await scheduler.wait(Math.min(1000, 100 * (attempt + 1)), { signal });
			}
			const body =
				path === "/assemble"
					? await assemblyStream(
							mediaStore(this.env.MEDIA),
							await req.json<{ movie: Movie; keys: Array<string> }>(),
						)
					: visualStream(mediaStore(this.env.MEDIA), await req.json<PhotoRequest>());
			const response = await port.fetch("http://encoder" + path, { method: "POST", body, signal });
			if (!response.ok) {
				throw new Error("Encoder rejected input " + (await response.text()).slice(0, 300));
			}
			const bytes = await response.arrayBuffer();
			return new Response(bytes);
		} catch (error) {
			return new Response(signal.aborted ? "Container deadline exceeded" : errorMessage(error), {
				status: 502,
			});
		} finally {
			clearTimeout(deadline);
			try {
				if (box?.running) {
					await box.destroy();
				}
			} finally {
				this.busy = false;
			}
		}
	}
}

async function authorized(request: Request, env: Env) {
	const auth = request.headers.get("authorization") ?? "";
	const encoder = new TextEncoder();
	const [actual, expected] = await Promise.all(
		[auth, "Bearer " + env.TOKEN].map((text) =>
			crypto.subtle.digest("SHA-256", encoder.encode(text)),
		),
	);
	return env.TOKEN && crypto.subtle.timingSafeEqual(actual, expected);
}
export default {
	async fetch(req: Request, env: Env) {
		try {
			return await route(req, env);
		} catch (error) {
			if (error instanceof Error && error.name === "InvalidMedia") {
				return new Response(errorMessage(error), { status: 400 });
			}
			return unavailable("agent", error);
		}
	},
};
async function route(req: Request, env: Env) {
	const { origin, pathname } = new URL(req.url);
	if (
		pathname === "/library" ||
		pathname.startsWith("/watch/") ||
		(pathname.startsWith("/library/") && pathname !== "/library/session")
	) {
		return libraryRequest(req, env, itemFor);
	}
	if (!(await authorized(req, env))) {
		return new Response(null, { status: 401, headers: { "www-authenticate": "Bearer" } });
	}
	if (req.headers.has("origin") && req.headers.get("origin") !== origin) {
		return new Response(null, { status: 403 });
	}
	if (req.method === "GET" && /^\/outputs\/[0-9a-f]{64}\.mp4$/.test(pathname)) {
		const item = await env.MEDIA.get(pathname.slice(1));
		if (!item) {
			return new Response(null, { status: 404 });
		}
		return new Response(item.body, {
			headers: {
				"content-type": "video/mp4",
				"cache-control": "private, no-store",
				"content-length": String(item.size),
			},
		});
	}
	const size = Number(req.headers.get("content-length"));
	if (pathname === "/library/session" && req.method === "POST") {
		if (!size || size > 4096) {
			return new Response(null, { status: 413 });
		}
		let studio;
		try {
			studio = libraryOrigin((await req.json<{ origin: string }>()).origin);
		} catch {
			return new Response("Check your Studio origin.", { status: 400 });
		}
		return Response.json(await issueSession(env.TOKEN, origin, studio), {
			headers: { "cache-control": "private, no-store" },
		});
	}
	if (pathname === "/photos" && req.method === "PUT") {
		if (!size || size > librarySettings.maxPhotoBytes) {
			return new Response(null, { status: 413 });
		}
		return Response.json(
			await savePhoto(mediaStore(env.MEDIA), new Uint8Array(await req.arrayBuffer())),
		);
	}
	if (pathname === "/voice" && req.method === "PUT") {
		if (!size || size > limits.maxSeconds * sampleRate * 2 + 65_536) {
			return new Response(null, { status: 413 });
		}
		return Response.json(
			await saveVoice(mediaStore(env.MEDIA), new Uint8Array(await req.arrayBuffer())),
		);
	}
	if (pathname !== "/mcp") {
		return new Response(null, { status: 404 });
	}
	if (req.method !== "POST") {
		return new Response(null, { status: 405, headers: { allow: "POST" } });
	}
	if (!size || size > 4 * Math.ceil(librarySettings.maxPhotoBytes / 3) + 4096) {
		return new Response(null, { status: 413 });
	}
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true,
	});
	const server = createServer(cloudBackend(env));
	try {
		await server.connect(transport);
		return await transport.handleRequest(req);
	} finally {
		await server.close();
	}
}
