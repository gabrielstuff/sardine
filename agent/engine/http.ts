import { z } from "zod";
import type { IncomingMessage, ServerResponse } from "node:http";
import { assetId, compose, recipeSchema, shotSchema, shotId } from "../domain/composition.ts";
import { createServer } from "node:http";
import { encodeChunk, assemble } from "./render.ts";
import { preview, storyboard } from "./picture.ts";
import { maxVisualBytes, readVisualRequest } from "./photos.ts";
import { limits, sampleRate } from "../domain/composition.ts";

const maxAssemblyBytes = limits.maxOutputBytes + sampleRate * 2 * limits.maxSeconds + 500_000;

const movieSchema = z.unknown().transform(compose);
const assembly = z.object({
	movie: movieSchema,
	voiceLength: z
		.number()
		.int()
		.min(0)
		.max(sampleRate * 2 * limits.maxSeconds),
});
const previewRequest = z.object({
	movie: movieSchema,
	other: movieSchema.optional(),
	frame: z.number().int().nonnegative().optional(),
});
const visual = shotSchema.omit({ id: true, note: true }).extend({
	photoIds: z.array(assetId.nullable()).optional(),
	layers: shotSchema.shape.layers.unwrap(),
});
const chunkRequest = recipeSchema
	.pick({ width: true, height: true, fps: true })
	.required()
	.extend({
		part: z.object({
			shotId,
			visual,
			from: z.number().int().nonnegative(),
			count: z.number().int().positive(),
			frames: z.number().int().positive(),
		}),
	})
	.refine(
		({ part, fps }) =>
			part.count <= limits.chunkSeconds * fps && part.from + part.count <= part.frames,
	);
export async function execute(path: string | undefined, bytes: Buffer<ArrayBuffer>) {
	if (path === "/assemble") {
		const newline = bytes.indexOf(10);
		if (newline < 0) {
			throw new Error("Missing assembly header");
		}
		const { movie, voiceLength } = assembly.parse(
			JSON.parse(bytes.subarray(0, newline).toString()),
		);
		if (newline + 1 + voiceLength >= bytes.length) {
			throw new Error("Missing assembly data");
		}
		const offset = newline + 1;
		const voice = voiceLength ? bytes.subarray(offset, offset + voiceLength) : undefined;
		return assemble(movie, [bytes.subarray(offset + voiceLength)], voice);
	}
	if (path === "/chunk") {
		const { photos, ...header } = await readVisualRequest(bytes);
		return encodeChunk({ ...chunkRequest.parse(header), photos });
	}
	if (path === "/image") {
		const input = await readVisualRequest(bytes);
		const { movie, frame, other } = previewRequest.parse(input);
		const { photos } = input;
		return JSON.stringify(
			frame === undefined ? storyboard(movie, other, photos) : preview(movie, frame, photos),
		);
	}
	throw new Error("Unsupported task");
}
async function handle(request: IncomingMessage, response: ServerResponse) {
	if (request.url === "/ready") {
		response.end("ok");
		return;
	}
	try {
		const parts = [];
		let total = 0;
		const maxBytes = request.url === "/assemble" ? maxAssemblyBytes : maxVisualBytes;
		for await (const part of request) {
			if (!Buffer.isBuffer(part)) {
				throw new Error("Expected binary render data");
			}
			total += part.length;
			if (total > maxBytes) {
				throw new Error("Payload too large");
			}
			parts.push(part);
		}
		response.end(await execute(request.url, Buffer.concat(parts)));
	} catch (error) {
		response.writeHead(400);
		response.end(error instanceof Error ? error.message.slice(0, 300) : "Invalid render request");
	}
}
if (import.meta.main) {
	createServer((request, response) => {
		void handle(request, response);
	}).listen(8080, "0.0.0.0");
	process.on("SIGTERM", () => process.exit(0));
}
