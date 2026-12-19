import { createServer } from "node:http";
import { encodeChunk, assemble } from "./render.mjs";
import { preview, storyboard } from "./picture.mjs";
import { limits, sampleRate } from "../domain/composition.mjs";

async function execute(path, bytes) {
	if (path === "/assemble") {
		const newline = bytes.indexOf(10);
		if (newline < 0) {
			throw new Error("Missing assembly header");
		}
		const { movie, voiceLength } = JSON.parse(bytes.subarray(0, newline).toString());
		const offset = newline + 1;
		const voice = voiceLength ? bytes.subarray(offset, offset + voiceLength) : undefined;
		return assemble(movie, [bytes.subarray(offset + voiceLength)], voice);
	}
	const input = JSON.parse(bytes.toString());
	if (path === "/chunk") {
		return encodeChunk(input);
	}
	if (path === "/image") {
		const { movie, frame, other } = input;
		return JSON.stringify(frame === undefined ? storyboard(movie, other) : preview(movie, frame));
	}
	throw new Error("Unsupported task");
}
async function handle(request, response) {
	if (request.url === "/ready") {
		response.end("ok");
		return;
	}
	try {
		const parts = [];
		let total = 0;
		for await (const part of request) {
			total += part.length;
			if (total > limits.maxOutputBytes + sampleRate * 2 * limits.maxSeconds + 500_000) {
				throw new Error("Payload too large");
			}
			parts.push(part);
		}
		response.end(await execute(request.url, Buffer.concat(parts)));
	} catch (error) {
		response.writeHead(400);
		response.end(error.message.slice(0, 300));
	}
}
createServer((request, response) => {
	void handle(request, response);
}).listen(8080, "0.0.0.0");
process.on("SIGTERM", () => process.exit(0));
