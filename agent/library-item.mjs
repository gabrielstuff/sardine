import { DurableObject } from "cloudflare:workers";
import { librarySettings } from "../lab/domain/library.mjs";
import { validatePhoto, photoPath } from "./domain/photos.mjs";
import {
	activeItem,
	fileKey,
	itemKey,
	issueShare,
	snapshot,
	summary,
	uploadLifetime,
} from "./domain/library.mjs";
import { finalPath } from "./jobs.mjs";

const missing = () => new Response("Project unavailable or expired.", { status: 404 });

// Each snapshot has one writer and one cleanup alarm. An interrupted upload
// stays invisible and expires before it can become a permanent orphan.
export class LibraryItem extends DurableObject {
	busy = false;

	async begin(id, data) {
		const entry = snapshot(id, data);
		const deadline = Date.now() + uploadLifetime;
		await this.ctx.storage.transaction(async (storage) => {
			if (await storage.get("id")) {
				throw Error("Snapshot already exists.");
			}
			await storage.put({ id, pending: entry, deadline });
			await storage.setAlarm(deadline);
		});
		return entry;
	}

	async commit(entry) {
		const bucket = this.env.MEDIA;
		const { id, project } = entry;
		for (let i = 0; i < project.photoCount; i++) {
			if (!(await bucket.head(fileKey(id, String(i))))) {
				throw Error("Missing photo.");
			}
		}
		if (entry.video) {
			const header = await bucket.get(fileKey(id, "video"), { range: { offset: 0, length: 12 } });
			if (
				!header ||
				new TextDecoder().decode((await header.arrayBuffer()).slice(4, 8)) !== "ftyp"
			) {
				throw Error("Missing or invalid MP4.");
			}
		}
		// Freeze uploads and schedule recovery before making the snapshot visible.
		await this.ctx.storage.transaction(async (storage) => {
			await storage.delete("pending");
			await storage.put({ committing: entry, deadline: entry.expiresAt });
			await storage.setAlarm(Date.now() + 60_000);
		});
		return this.finishCommit(entry);
	}

	async finishCommit(entry) {
		const bucket = this.env.MEDIA;
		// A retry must preserve links created after the index became visible.
		if (!(await bucket.head(itemKey(entry.id)))) {
			await bucket.put(itemKey(entry.id), JSON.stringify(entry));
		}
		await this.ctx.storage.transaction(async (storage) => {
			await storage.delete("committing");
			await storage.setAlarm(entry.expiresAt);
		});
		return summary(entry);
	}

	// Copy only an operator-selected album. Library retention is independent of
	// the agent's render cache, even when two snapshots use identical photos.
	async publish(id, data, movieId, ids) {
		const entry = await this.begin(id, data);
		const bucket = this.env.MEDIA;
		for (const [index, photo] of ids.entries()) {
			const source = await bucket.get(photoPath(photo));
			if (!source) {
				throw Error("Missing agent photo.");
			}
			await bucket.put(fileKey(id, String(index)), source.body);
		}
		const output = await bucket.get(await finalPath(movieId));
		if (!output) {
			throw Error("Render this movie before saving it.");
		}
		await bucket.put(fileKey(id, "video"), output.body);
		return this.commit(entry);
	}

	async purge(id) {
		const bucket = this.env.MEDIA;
		await bucket.delete(itemKey(id));
		const files = await bucket.list({ prefix: fileKey(id, "") });
		if (files.objects.length) {
			await bucket.delete(files.objects.map(({ key }) => key));
		}
		await this.ctx.storage.deleteAll();
		await this.ctx.storage.deleteAlarm();
	}
	async alarm() {
		const id = await this.ctx.storage.get("id");
		if (!id) {
			return;
		}
		const deadline = await this.ctx.storage.get("deadline");
		if (this.busy) {
			await this.ctx.storage.setAlarm(Date.now() + 60_000);
			return;
		}
		this.busy = true;
		try {
			if (Date.now() >= deadline) {
				await this.purge(id);
			} else {
				const entry = await this.ctx.storage.get("committing");
				if (entry) {
					await this.finishCommit(entry);
				} else {
					await this.ctx.storage.setAlarm(deadline);
				}
			}
		} catch (error) {
			await this.ctx.storage.setAlarm(Date.now() + 60_000);
			throw error;
		} finally {
			this.busy = false;
		}
	}
	async fetch(request) {
		if (this.busy) {
			return new Response("This project is busy. Retry shortly.", { status: 409 });
		}
		this.busy = true;
		try {
			return await this.change(request);
		} finally {
			this.busy = false;
		}
	}
	async change(request) {
		const { pathname, origin } = new URL(request.url);
		const [, , id, action] = pathname.split("/");
		const { method } = request;
		const storage = this.ctx.storage;
		if (id !== (await storage.get("id"))) {
			return missing();
		}
		if (!action && method === "DELETE") {
			await storage.transaction(async (tx) => {
				await tx.put("deadline", Date.now());
				await tx.setAlarm(Date.now() + 60_000);
			});
			try {
				await this.purge(id);
			} catch {
				return new Response("Deletion will retry automatically. Refresh the library shortly.", {
					status: 503,
				});
			}
			return new Response(null, { status: 204 });
		}
		if (Date.now() >= (await storage.get("deadline"))) {
			return missing();
		}
		const bucket = this.env.MEDIA;
		if (action === "share" && ["POST", "DELETE"].includes(method)) {
			const entry = await activeItem(bucket, id);
			if (!entry?.video) {
				return missing();
			}
			if (method === "DELETE") {
				delete entry.share;
				await bucket.put(itemKey(id), JSON.stringify(entry));
				return new Response(null, { status: 204 });
			}
			const { share, token, expiresAt } = await issueShare(entry);
			await bucket.put(itemKey(id), JSON.stringify({ ...entry, share }));
			return Response.json({ url: origin + "/watch/" + id + "/" + token, expiresAt });
		}
		const entry = await storage.get("pending");
		if (action === "commit" && method === "POST") {
			if (!entry) {
				const committing = await storage.get("committing");
				if (committing) {
					return Response.json(await this.finishCommit(committing));
				}
				const existing = await activeItem(bucket, id);
				return existing ? Response.json(summary(existing)) : missing();
			}
			try {
				return Response.json(await this.commit(entry));
			} catch {
				if (await storage.get("committing")) {
					return new Response("Save queued for retry. Refresh the library in one minute.", {
						status: 503,
					});
				}
				return new Response("Check all photos and the MP4 before saving.", { status: 400 });
			}
		}
		if (!entry || method !== "PUT") {
			return missing();
		}
		const size = Number(request.headers.get("content-length"));
		if (action === "video" && entry.video) {
			if (!size || size > librarySettings.maxVideoBytes) {
				return new Response("MP4 too large.", { status: 413 });
			}
			await bucket.put(fileKey(id, action), request.body);
		} else if (/^(0|[1-9]\d?)$/.test(action) && Number(action) < entry.project.photoCount) {
			if (!size || size > librarySettings.maxPhotoBytes) {
				return new Response("Photo too large.", { status: 413 });
			}
			const bytes = new Uint8Array(await request.arrayBuffer());
			try {
				validatePhoto(bytes);
			} catch {
				return new Response("Invalid photo.", { status: 400 });
			}
			await bucket.put(fileKey(id, action), bytes);
		} else {
			return missing();
		}
		return new Response(null, { status: 204 });
	}
}
