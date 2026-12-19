import { DurableObject, exports } from "cloudflare:workers";

import { isConfiguredInstance } from "../src/configured-instance.ts";
import { isScenePath } from "./domain/render-settings.mjs";
import { defaultInstance } from "./domain/instances.mjs";

function instanceType(req: Request) {
	const instance = req.headers.get("x-instance") ?? defaultInstance;
	return isConfiguredInstance(instance) ? instance : null;
}
export class Encoder extends DurableObject<Env> {
	private busy = false;
	override async fetch(req: Request) {
		const path = new URL(req.url).pathname;
		const instance = instanceType(req);
		if (!instance) {
			return new Response(null, { status: 400 });
		}
		if (!isScenePath(path)) {
			return new Response(null, { status: 404 });
		}
		if (this.busy) {
			return new Response(null, { status: 409 });
		}
		const box = this.ctx.container;
		if (!box) {
			throw new Error("Missing renderer");
		}
		this.busy = true;
		const started = Date.now();
		const sample = crypto.randomUUID();
		try {
			if (!box.running) {
				box.start({
					image: box.images.base,
					instance,
					enableInternet: false,
					labels: { film: path.slice(1), tier: instance, sample },
				});
			}
			await box.setInactivityTimeout(120_000);
			const port = box.getTcpPort(8080);
			// Retry readiness only. A second POST would double the work.
			for (let attempt = 0; ; attempt++) {
				try {
					const ready = await port.fetch("http://encoder/ready", {
						signal: AbortSignal.timeout(3000),
					});
					await ready.body?.cancel();
					if (ready.ok) {
						break;
					}
				} catch {
					// The socket may not yet be listening.
				}
				if (attempt >= 30 || Date.now() - started > 45_000) {
					throw new Error("Renderer unavailable");
				}
				await scheduler.wait(Math.min(1000, 100 * (attempt + 1)));
			}
			const ready = Date.now();
			const result = await port.fetch("http://encoder" + path, {
				method: "POST",
				signal: AbortSignal.timeout(110_000),
			});
			if (!result.ok) {
				throw new Error("Encoding failed");
			}
			const stats = result.headers.get("x-sardine");
			if (!stats) {
				throw new Error("Missing counters");
			}
			// This short benchmark fits in memory. Shut down before client transfer.
			const body = await result.arrayBuffer();
			const stopped = box.monitor().then(
				() => true,
				() => false,
			);
			box.signal(15);
			const clean = await Promise.race([stopped, scheduler.wait(3000).then(() => false)]);
			if (!clean && box.running) {
				await box.destroy();
			}
			return new Response(body, {
				headers: {
					"content-type": "video/mp4",
					"cache-control": "private, no-store",
					"x-sardine": stats,
					"x-instance": instance,
					"x-sample": sample,
					"x-shutdown": clean ? "clean" : "forced",
					"x-start-ms": String(ready - started),
					"x-box-ms": String(Date.now() - started),
				},
			});
		} finally {
			try {
				if (box.running) {
					await box.destroy();
				}
			} finally {
				this.busy = false;
			}
		}
	}
}

export default {
	async fetch(req, env) {
		const auth = req.headers.get("authorization") ?? "";
		const encoder = new TextEncoder();
		const [actual, expected] = await Promise.all(
			[auth, "Bearer " + env.TOKEN].map((x) => crypto.subtle.digest("SHA-256", encoder.encode(x))),
		);
		if (!env.TOKEN || !crypto.subtle.timingSafeEqual(actual, expected)) {
			return new Response(null, { status: 401 });
		}
		const path = new URL(req.url).pathname;
		const instance = instanceType(req);
		if (!instance) {
			return new Response(null, { status: 400 });
		}
		if (req.method !== "POST" || !isScenePath(path)) {
			return new Response(null, { status: 404 });
		}
		// Isolate this benchmark from objects that used the earlier fixed-size protocol.
		return exports.Encoder.getByName("v3-" + instance + "-" + path.slice(1)).fetch(
			"https://worker" + path,
			{
				method: "POST",
				headers: { "x-instance": instance },
			},
		);
	},
} satisfies ExportedHandler<Env>;
