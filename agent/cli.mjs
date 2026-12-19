#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./tools.mjs";
import { localBackend } from "./local.mjs";

if (process.argv[2] === "mcp" && process.argv.length === 3) {
	await createServer(localBackend()).connect(new StdioServerTransport());
} else {
	const { run } = await import("./commands.mjs");
	try {
		await run(process.argv.slice(2));
	} catch (error) {
		process.stderr.write(error.message + "\n");
		process.exitCode = 1;
	}
}
