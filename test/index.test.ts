import { env, exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";
import settings from "../sardine.config.json" with { type: "json" };
import { assetId, encodeText } from "../src/domain/asset-identity.ts";
import { plan } from "../src/plan.ts";
import { link, unpack } from "../src/mp4.ts";
import type { Asset } from "../src/mp4.ts";
import { interval, ranges } from "../src/serve.ts";

function description(width: number, height: number) {
	const data = new Uint8Array(44);
	const view = new DataView(data.buffer);
	view.setUint32(4, 1);
	view.setUint32(8, 36);
	data.set(new TextEncoder().encode("avc1"), 12);
	view.setUint16(40, width);
	view.setUint16(42, height);
	return data.toBase64();
}

const clip: Asset = {
	key: "media/test",
	kind: "video",
	sizes: [1, 2, 3],
	description: description(1280, 720),
	duration: 3,
};
const card = { title: "Sardine", frames: 60 };
it("preserves portrait and landscape dimensions in the track header", () => {
	for (const [width, height] of [
		[1280, 720],
		[720, 1280],
		[1080, 1920],
	]) {
		const asset = { ...clip, description: description(width, height) };
		const { header } = link([{ asset, frames: 3 }]);
		const pos = Array.from(header, (b) => String.fromCharCode(b))
			.join("")
			.indexOf("tkhd");
		const view = new DataView(header.buffer);
		expect(view.getUint32(pos + 80)).toBe(width * 65_536);
		expect(view.getUint32(pos + 84)).toBe(height * 65_536);
	}
	expect(() => link([{ asset: { ...clip, description: "AAAAAA==" }, frames: 3 }])).toThrow("AVC");
});
it("deduplicates across edits and holds but separates pixel changes", async () => {
	const { shots, cards } = await plan({
		shots: [
			card,
			{
				frames: 13,
				title: "Sardine",
				palette: Object.keys(settings.landscape.palettes)[0],
				motion: 1,
			},
			{ ...card, label: "version B" },
		],
	});
	expect(cards.size).toBe(2);
	expect(shots[0].id).toBe(shots[1].id);
	expect(shots[2].id).not.toBe(shots[0].id);
});
it("tracks only relevant encoder settings when caching assets", async () => {
	const input = encodeText("fixture");
	const audio = await assetId("audio", input);
	const video = await assetId("video", input);
	const differentVideo = {
		...settings,
		media: { ...settings.media, framesPerSecond: settings.media.framesPerSecond + 1 },
	};
	expect(await assetId("video", input, differentVideo)).not.toBe(video);
	expect(await assetId("audio", input, differentVideo)).toBe(audio);
	const differentAudio = {
		...settings,
		media: { ...settings.media, audioSampleRate: settings.media.audioSampleRate + 1 },
	};
	expect(await assetId("video", input, differentAudio)).toBe(video);
	expect(await assetId("audio", input, differentAudio)).not.toBe(audio);
	const { cards, shots } = await plan({ shots: [card] });
	const colors = Object.values(settings.landscape.palettes)[0];
	const original = cards.get(shots[0].id);
	expect(new TextDecoder().decode(original)).toContain(JSON.stringify(colors));
	const changed = encodeText(
		JSON.stringify({ title: card.title, label: "SARDINE", colors: colors.toReversed(), motion: 1 }),
	);
	expect(await assetId("card", changed)).not.toBe(shots[0].id);
});
it("validates the full recipe before dispatch", async () => {
	for (const shots of [
		[],
		[null],
		[{ ...card, frames: 0 }],
		[{ ...card, frames: 0.5 }],
		[{ ...card, extra: 3 }],
		[{ ...card, motion: 121 }],
		[{ ...card, frames: 18_000 }, card],
		Array.from({ length: 257 }, (_, i) => ({ ...card, title: String(i) })),
	]) {
		await expect(plan({ shots })).rejects.toThrow();
	}
});
it("trims and holds using the same sample bytes", () => {
	const movie = link([
		{ asset: clip, frames: 2 },
		{ asset: clip, frames: 90 },
	]);
	expect(movie.parts.map((p) => p.length)).toEqual([3, 6]);
	expect(movie.frames).toBe(92);
	expect(movie.samples).toBe(5);
	expect(movie.bytes).toBe(movie.header.length + 9);
	expect(() =>
		link([
			{ asset: clip, frames: 1 },
			{ asset: { ...clip, description: "" }, frames: 2 },
		]),
	).toThrow("Incompatible");
	expect(() => unpack(new Uint8Array([0, 0, 0, 2, 123, 125]))).toThrow();
});
it("preserves AAC packet offsets at cuts off the packet grid", () => {
	const shots = Array.from({ length: 30 }, () => ({ asset: clip, frames: 1 }));
	const bed: Asset = {
		kind: "audio",
		duration: 48_000,
		sizes: Array.from({ length: 48 }, () => 10),
		key: "audio",
		description: "AAAAAA==",
	};
	const movie = link(shots, bed);
	const audio = movie.parts.filter((p) => p.key === "audio");
	let offset = 0;
	for (const part of audio) {
		expect(part.offset).toBe(offset);
		offset += part.length;
	}
	expect(offset).toBe(480);
	expect(() => link(shots, { ...bed, duration: 47_999 })).toThrow("Soundtrack");
});
it("maps HTTP ranges onto stored extents", () => {
	expect(interval("bytes=-2", 10)).toEqual({ start: 8, end: 10 });
	expect(interval("bytes=7-", 10)).toEqual({ start: 7, end: 10 });
	expect(interval("bytes=0-10", 10)).toEqual({ start: 0, end: 10 });
	for (const invalid of ["bytes=-0", "bytes=10-", "bytes=9-3", "bytes=-", "bytes=0-1,4-5"]) {
		expect(interval(invalid, 10)).toBeNull();
	}
	const parts = [
		{ key: "a", offset: 0, length: 10 },
		{ key: "b", offset: 12, length: 10 },
	];
	expect(ranges(parts, 5, 0, 5)).toEqual([]);
	expect(ranges(parts, 5, 14, 18)).toEqual([
		{ key: "a", offset: 9, length: 1 },
		{ key: "b", offset: 12, length: 3 },
	]);
	expect(ranges(parts, 5, 17, 20)).toEqual([{ key: "b", offset: 14, length: 3 }]);
});
it("denies unauthenticated renders", async () => {
	const response = await exports.default.fetch("https://example.com/movies", { method: "POST" });
	expect(response.status).toBe(401);
});
it("links cached shots in workerd and reads only the requested range", async () => {
	const id = "a".repeat(64);
	await env.MEDIA.put("index/" + id, JSON.stringify(clip));
	await env.MEDIA.put(clip.key, "abcdef");
	const headers = { Authorization: "Bearer " + env.TOKEN };
	const body = JSON.stringify({
		shots: [
			{ asset: id, frames: 1 },
			{ asset: id, frames: 3 },
			{ asset: id, frames: 3 },
		],
	});
	const result = await exports.default.fetch("https://example.com/movies", {
		method: "POST",
		headers,
		body,
	});
	expect(result.status).toBe(200);
	const { path, bytes, rendered } = await result.json<{
		path: string;
		bytes: number;
		rendered: number;
	}>();
	expect(rendered).toBe(0);
	const url = "https://example.com" + path;
	const response = await exports.default.fetch(url, { headers: { ...headers, Range: "bytes=-9" } });
	expect(response.status).toBe(206);
	expect(response.headers.get("Content-Range")).toBe(`bytes ${bytes - 9}-${bytes - 1}/${bytes}`);
	expect(new TextDecoder().decode(await response.arrayBuffer())).toBe("defabcdef");
	const full = await exports.default.fetch(url, { headers });
	expect((await full.arrayBuffer()).byteLength).toBe(bytes);
});
