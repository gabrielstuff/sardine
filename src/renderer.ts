import { DurableObject } from "cloudflare:workers";
import { unpack } from "./mp4.ts";
import type { Asset } from "./mp4.ts";

import settings from "../sardine.config.json" with { type: "json" };
import { isConfiguredInstance } from "./configured-instance.ts";
import { digest } from "./domain/asset-identity.ts";
import type { AssetInput } from "./domain/asset-identity.ts";

const { movieEncoder } = settings.cloudflare;
function encoderInstance() {
	const { instance } = movieEncoder;
	if (!isConfiguredInstance(instance)) {
		throw new Error("Unconfigured movie encoder instance");
	}
	return instance;
}
const instance = encoderInstance();

export async function lookup(bucket: R2Bucket, id: string) {
	const entry = await bucket.get("index/" + id);
	return entry?.json<Asset>();
}

// Each lane serializes jobs and checks for results saved by previous requests.
export class Renderer extends DurableObject<Env> {
	private tail = Promise.resolve();
	private pending = 0;
	private pendingBytes = 0;

	async produce(id: string, kind: AssetInput, bytes: Uint8Array<ArrayBuffer>) {
		if (
			this.pending >= movieEncoder.maxPendingJobs ||
			this.pendingBytes + bytes.length > movieEncoder.maxPendingBytes
		) {
			return { status: 503 } as const;
		}
		this.pending++;
		this.pendingBytes += bytes.length;
		const work = this.tail.then(() => this.run(id, kind, bytes));
		this.tail = work.then(
			() => {},
			() => {},
		);
		try {
			return await work;
		} finally {
			this.pending--;
			this.pendingBytes -= bytes.length;
		}
	}

	private async run(id: string, kind: AssetInput, bytes: Uint8Array<ArrayBuffer>) {
		const bucket = this.env.MEDIA;
		const hit = await lookup(bucket, id);
		if (hit) {
			return { status: 200, asset: hit, rendered: false } as const;
		}
		const container = this.ctx.container;
		if (!container) {
			throw new Error("Missing renderer");
		}
		if (!container.running) {
			container.start({
				image: container.images.base,
				instance,
				enableInternet: false,
			});
		}
		await container.setInactivityTimeout(movieEncoder.idleMs);
		// The first POST doubles as the readiness check. The encoder has no
		// side effects. Retry transport failures during startup, never HTTP errors.
		const deadline = Date.now() + 15_000;
		let response: Response;
		for (let attempt = 0; ; attempt++) {
			try {
				response = await container.getTcpPort(8080).fetch("http://container/" + kind, {
					method: "POST",
					headers: { "Content-Type": "application/octet-stream" },
					body: bytes,
					signal: AbortSignal.timeout(75_000),
				});
				break;
			} catch (error) {
				if (attempt >= 20 || Date.now() >= deadline) {
					throw error;
				}
				await scheduler.wait(Math.min(1000, 100 * 2 ** attempt));
			}
		}
		if (!response.ok) {
			await response.body?.cancel();
			return { status: response.status === 422 ? 422 : 502 } as const;
		}
		const { meta, data } = unpack(new Uint8Array(await response.arrayBuffer()));
		// Commit immutable bytes before publishing the index. Even an encoder
		// upgrade cannot invalidate offsets in a previously published movie.
		const asset = { ...meta, key: "media/" + (await digest(data)) };
		await bucket.put(asset.key, data, { onlyIf: { etagDoesNotMatch: "*" } });
		await bucket.put("index/" + id, JSON.stringify(asset));
		return { status: 200, asset, rendered: true } as const;
	}
}
