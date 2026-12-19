import type { Part } from "./mp4.ts";

export type Movie = {
	header: string;
	bytes: number;
	frames: number;
	samples: number;
	parts: Array<Part>;
};

export function interval(value: string | null, size: number) {
	if (value === null) {
		return { start: 0, end: size };
	}
	const match = /^bytes=(\d*)-(\d*)$/.exec(value);
	if (!match || (!match[1] && !match[2])) {
		return null;
	}
	const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
	const end = !match[1] || !match[2] ? size : Math.min(size, Number(match[2]) + 1);
	return start < end ? { start, end } : null;
}

// Intersect a half-open virtual range with each media extent, in file order.
export function ranges(parts: Array<Part>, base: number, start: number, end: number) {
	const result: Array<Part> = [];
	for (const part of parts) {
		if (base >= end) {
			break;
		}
		const left = Math.max(start - base, 0);
		const right = Math.min(end - base, part.length);
		if (left < right) {
			result.push({ key: part.key, offset: part.offset + left, length: right - left });
		}
		base += part.length;
	}
	return result;
}

const tag = (part: Part) => [part.key, part.offset, part.length].join("/");
async function stream(
	bucket: R2Bucket,
	movie: Movie,
	start: number,
	end: number,
	sink: WritableStream<Uint8Array>,
) {
	const header = Uint8Array.fromBase64(movie.header);
	const parts = ranges(movie.parts, header.length, start, end);
	const counts = new Map<string, number>();
	const cache = new Map<string, Uint8Array>();
	let budget = 4 * 1024 * 1024;
	for (const p of parts) {
		counts.set(tag(p), (counts.get(tag(p)) ?? 0) + 1);
	}
	async function write(data: Uint8Array) {
		const writer = sink.getWriter();
		try {
			await writer.write(data);
		} finally {
			writer.releaseLock();
		}
	}
	try {
		if (start < header.length) {
			await write(header.subarray(start, end));
		}
		for (const p of parts) {
			const key = tag(p);
			const hit = cache.get(key);
			if (hit) {
				await write(hit);
				continue;
			}
			const object = await bucket.get(p.key, { range: { offset: p.offset, length: p.length } });
			if (!object) {
				throw new Error("Media missing");
			}
			if ((counts.get(key) ?? 0) > 1 && p.length <= budget) {
				const data = new Uint8Array(await object.arrayBuffer());
				budget -= data.length;
				cache.set(key, data);
				await write(data);
			} else {
				await object.body.pipeTo(sink, { preventClose: true });
			}
		}
		await sink.close();
	} catch (error) {
		await sink.abort(error);
	}
}

export async function serve(request: Request, bucket: R2Bucket, id: string, ctx: ExecutionContext) {
	const movie = await (await bucket.get("movies/" + id))?.json<Movie>();
	if (!movie) {
		return new Response(null, { status: 404 });
	}
	const etag = '"' + id + '"';
	const headers = new Headers({
		"Content-Type": "video/mp4",
		"Accept-Ranges": "bytes",
		"Cache-Control": "private, no-transform",
		ETag: etag,
	});
	if (request.headers.get("If-None-Match") === etag) {
		return new Response(null, { status: 304, headers });
	}
	const validator = request.headers.get("If-Range");
	const range =
		request.method === "HEAD" || (validator && validator !== etag)
			? null
			: request.headers.get("Range");
	const span = interval(range, movie.bytes);
	if (!span) {
		headers.set("Content-Range", "bytes */" + movie.bytes);
		return new Response(null, { status: 416, headers });
	}
	const { start, end } = span;
	headers.set("Content-Length", String(end - start));
	if (request.method === "HEAD") {
		return new Response(null, { headers });
	}
	if (range) {
		headers.set("Content-Range", `bytes ${start}-${end - 1}/${movie.bytes}`);
	}
	const output = new FixedLengthStream(end - start);
	ctx.waitUntil(stream(bucket, movie, start, end, output.writable));
	return new Response(output.readable, { status: range ? 206 : 200, headers });
}
