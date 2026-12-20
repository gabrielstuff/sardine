import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { compose, assetId } from "./domain/composition.ts";
import { quoteSchema, jobSchema } from "./domain/job.ts";
import type { Job } from "./domain/job.ts";
const saved = z.looseObject({ id: assetId });
const imageReport = z.looseObject({ image: z.object({ data: z.string(), mimeType: z.string() }) });
const recipe = z.looseObject({ recipe: z.unknown().transform(compose) });
const issue = z.object({
	shot: z.string(),
	code: z.string(),
	message: z.string(),
	fixed: z.boolean(),
});
const snapshot = z.looseObject({ id: z.string(), video: z.boolean(), photoCount: z.number() });
const results = {
	catalog: z.looseObject({ backend: z.string() }),
	draft: recipe,
	get: recipe,
	edit: saved,
	create: saved,
	estimate: quoteSchema,
	validate: z.looseObject({ frames: z.number(), valid: z.boolean(), issues: z.array(issue) }),
	preview: imageReport,
	storyboard: imageReport.extend({ samples: z.array(z.unknown()) }),
	compare: imageReport.extend({ changed: z.array(z.string()) }),
	review: imageReport.extend({ id: assetId, fixed: z.array(issue) }),
	render: jobSchema,
	status: jobSchema,
	photo: saved,
	library_import: saved,
	library_list: z.looseObject({ items: z.array(snapshot) }),
	library_save: snapshot,
};
type Results = { [K in keyof typeof results]: z.output<(typeof results)[K]> };
const parsers: { [K in keyof Results]: z.ZodType<Results[K]> } = results;
export type Remote = ReturnType<typeof cloudConnection>;
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { limits } from "./domain/composition.ts";

export const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
export function cloudConnection(
	endpoint = process.env.SARDINE_URL,
	token = process.env.SARDINE_TOKEN,
) {
	if (!endpoint || !token) {
		throw new Error("Provide SARDINE_URL and SARDINE_TOKEN");
	}
	const url = new URL(endpoint);
	if (
		url.pathname !== "/mcp" ||
		url.username ||
		url.password ||
		url.search ||
		url.hash ||
		!(
			url.protocol === "https:" ||
			(url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname))
		)
	) {
		throw new Error("Use an HTTPS /mcp endpoint or local development address");
	}
	const requestInit = { headers: { Authorization: "Bearer " + token }, redirect: "error" as const };
	return {
		url,
		requestInit,
		async fetch(path: string, options: RequestInit = {}) {
			const target = new URL(path, url);
			if (target.origin !== url.origin) {
				throw new Error("Unexpected origin");
			}
			const response = await fetch(target, { ...options, ...requestInit });
			if (!response.ok) {
				throw new Error("Sardine returned HTTP " + response.status);
			}
			return response;
		},
	};
}
export async function connect(remote?: Remote) {
	const client = new Client({ name: "sardine-cli", version: "1.0.0" });
	const transport = remote
		? new StreamableHTTPClientTransport(remote.url, { requestInit: remote.requestInit })
		: new StdioClientTransport({
				command: process.execPath,
				args: [cli, "mcp"],
				env: process.env.SARDINE_HOME ? { SARDINE_HOME: process.env.SARDINE_HOME } : {},
			});
	await client.connect(transport);
	async function call<K extends keyof Results>(name: K, args: object = {}): Promise<Results[K]> {
		const response = CallToolResultSchema.parse(
			await client.callTool({ name: "sardine_" + name, arguments: { ...args } }, undefined, {
				timeout: (limits.timeoutSeconds + 30) * 1000,
			}),
		);
		const [message, image] = response.content;
		if (message?.type !== "text" || (image && image.type !== "image")) {
			throw new Error("Invalid tool result");
		}
		if (response.isError) {
			throw new Error(message.text);
		}
		const report = z.looseObject({}).parse(JSON.parse(message.text));
		return parsers[name].parse(image ? { ...report, image } : report);
	}
	async function finish(job: Job) {
		const deadline = Date.now() + limits.jobTtlMinutes * 60_000;
		while (!["complete", "failed"].includes(job.state)) {
			if (Date.now() > deadline) {
				throw new Error("Timed out waiting for job " + job.jobId);
			}
			await wait(remote ? 1000 : 150);
			job = await call("status", { jobId: job.jobId });
		}
		if (job.state === "failed") {
			throw new Error(job.error);
		}
		if (!job.file || !job.finishedAt) {
			throw new Error("Missing render result");
		}
		return { ...job, file: job.file, finishedAt: job.finishedAt };
	}
	return { client, call, finish, close: () => client.close() };
}
