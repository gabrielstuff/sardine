import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { limits } from "./domain/composition.mjs";

export const cli = fileURLToPath(new URL("./cli.mjs", import.meta.url));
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
	const requestInit = { headers: { Authorization: "Bearer " + token }, redirect: "error" };
	return {
		url,
		requestInit,
		async fetch(path, options = {}) {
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
export async function connect(remote) {
	const client = new Client({ name: "sardine-cli", version: "1.0.0" });
	const transport = remote
		? new StreamableHTTPClientTransport(remote.url, { requestInit: remote.requestInit })
		: new StdioClientTransport({
				command: process.execPath,
				args: [cli, "mcp"],
				env: process.env.SARDINE_HOME ? { SARDINE_HOME: process.env.SARDINE_HOME } : {},
			});
	await client.connect(transport);
	async function call(name, args = {}) {
		const response = await client.callTool(
			{ name: "sardine_" + name, arguments: args },
			undefined,
			{ timeout: (limits.timeoutSeconds + 30) * 1000 },
		);
		const [message, image] = response.content;
		if (response.isError) {
			throw new Error(message.text);
		}
		return { ...JSON.parse(message.text), ...(image ? { image } : null) };
	}
	async function finish(job) {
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
		return job;
	}
	return { client, call, finish, close: () => client.close() };
}
