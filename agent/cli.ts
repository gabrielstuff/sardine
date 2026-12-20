#!/usr/bin/env node
import { errorMessage } from "../lab/domain/errors.ts";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./tools.ts";
import { localBackend } from "./local.ts";

if (process.argv[2] === "mcp" && process.argv.length === 3) {
	await createServer(localBackend()).connect(new StdioServerTransport());
} else {
	const { run } = await import("./commands.ts");
	try {
		await run(process.argv.slice(2));
	} catch (error) {
		process.stderr.write(errorMessage(error) + "\n");
		process.exitCode = 1;
	}
}
