import { z } from "zod";
import type { Remote } from "./client.ts";
interface Options {
	cloud?: boolean;
	local?: boolean;
	"max-usd"?: string;
	output?: string;
}
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { cli, cloudConnection, connect } from "./client.ts";
import { saveVoice } from "./jobs.ts";
import { localBackend } from "./local.ts";
import { limits } from "./domain/composition.ts";
import { savePhoto, validatePhoto } from "./domain/photos.ts";
import { libraryOrigin } from "../lab/domain/library.ts";

const example = new URL("../examples/pulse.json", import.meta.url);
function print(data: unknown) {
	process.stdout.write(JSON.stringify(data, null, 2) + "\n");
}
function installed(program: string, flag = "--version") {
	return spawnSync(program, [flag], { stdio: "ignore" }).status === 0;
}
function detect() {
	return {
		ffmpeg: installed("ffmpeg", "-version"),
		ffprobe: installed("ffprobe", "-version"),
		codex: installed("codex"),
		claude: installed("claude"),
	};
}
async function installSkill(folder: string) {
	const source = fileURLToPath(new URL("../.agents/skills/sardine", import.meta.url));
	const target = join(folder, "skills", "sardine");
	await mkdir(dirname(target), { recursive: true });
	try {
		await symlink(source, target, "dir");
	} catch (error) {
		if (
			!(error instanceof Error) ||
			!("code" in error) ||
			error.code !== "EEXIST" ||
			(await realpath(target)) !== (await realpath(source))
		) {
			throw new Error("Existing skill at " + target + " was preserved", { cause: error });
		}
	}
	return target;
}
async function register(agent: "codex" | "claude", remote?: Remote) {
	const codex = agent === "codex";
	const name = remote ? "sardine-cloud" : "sardine";
	if (remote && !codex) {
		throw new Error(
			"Use the Codex cloud option or configure a bearer environment variable in your client",
		);
	}
	const skill = await installSkill(
		codex
			? (process.env.CODEX_HOME ?? join(homedir(), ".codex"))
			: (process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude")),
	);
	const get = spawnSync(agent, ["mcp", "get", name], { encoding: "utf8" });
	if (get.status === 0) {
		if (!get.stdout.includes(remote ? remote.url.href : cli)) {
			throw new Error("Existing MCP registration preserved. Check " + agent + " mcp get " + name);
		}
		return { agent, skill, name, existing: true };
	}
	const args = remote
		? [name, "--url", remote.url.href, "--bearer-token-env-var", "SARDINE_TOKEN"]
		: [...(codex ? [] : ["--scope", "user"]), name, "--", process.execPath, cli, "mcp"];
	const result = spawnSync(agent, ["mcp", "add", ...args], { encoding: "utf8" });
	if (result.status !== 0) {
		throw new Error("MCP registration failed for " + agent);
	}
	return { agent, skill, name };
}
export function selectCloud(options: Options, ffmpeg: boolean) {
	const allowance = Number(options["max-usd"]);
	if (options["max-usd"] !== undefined && !(allowance > 0 && allowance <= limits.maxUsd)) {
		throw new Error("Specify a positive --max-usd up to " + limits.maxUsd);
	}
	if (options.cloud && options.local) {
		throw new Error("Choose one target");
	}
	if (options.cloud) {
		return true;
	}
	if (ffmpeg) {
		return false;
	}
	if (
		!options.local &&
		options["max-usd"] &&
		process.env.SARDINE_URL &&
		process.env.SARDINE_TOKEN
	) {
		return true;
	}
	throw new Error("Install FFmpeg or configure the cloud endpoint, token and --max-usd");
}
async function render(remote: Remote | undefined, path: string | URL, options: Options) {
	const recipe: unknown = JSON.parse(await readFile(path, "utf8"));
	const connection = await connect(remote);
	try {
		const { call, finish } = connection;
		const validation = await call("validate", { recipe });
		if (!validation.valid) {
			throw new Error(JSON.stringify(validation.issues));
		}
		const { id } = await call("create", { recipe });
		const quote = await call("estimate", { id });
		const maxUsd = options["max-usd"] === undefined ? undefined : Number(options["max-usd"]);
		const job = await finish(await call("render", { id, maxUsd }));
		let file = job.file;
		if (options.output) {
			const data = remote
				? new Uint8Array(await (await remote.fetch(file)).arrayBuffer())
				: await readFile(file);
			file = resolve(options.output);
			await writeFile(file, data, { flag: "wx", mode: 0o600 });
		}
		return {
			target: remote ? "cloud" : "local",
			id,
			jobId: job.jobId,
			quote,
			file,
			elapsedMs: job.finishedAt - job.startedAt,
		};
	} finally {
		await connection.close();
	}
}
export async function run(args: Array<string>) {
	if (!args.length || args[0] === "help" || args.includes("--help") || args.includes("-h")) {
		print({
			commands: [
				"init [--local | --cloud --max-usd 0.02] [--claude | --no-register]",
				"mcp",
				"voice file.wav [--cloud]",
				"photo file.jpg [--cloud]",
				"library --studio https://your-studio.example",
				"render recipe.json [--local | --cloud --max-usd 0.02] [--output film.mp4]",
			],
		});
		return;
	}
	const {
		values: options,
		positionals: [command, path],
	} = parseArgs({
		args,
		allowPositionals: true,
		options: {
			cloud: { type: "boolean" },
			local: { type: "boolean" },
			claude: { type: "boolean" },
			"no-register": { type: "boolean" },
			"max-usd": { type: "string" },
			output: { type: "string" },
			studio: { type: "string" },
		},
	});
	if (command === "library") {
		if (!options.studio || options.local) {
			throw new Error("Specify --studio with your trusted Studio origin.");
		}
		const origin = libraryOrigin(options.studio);
		const connection = cloudConnection();
		const response = await connection.fetch("/library/session", {
			method: "POST",
			body: JSON.stringify({ origin }),
		});
		const { token, expiresAt } = z
			.object({ token: z.string(), expiresAt: z.number() })
			.parse(await response.json());
		process.stdout.write(
			"Paste this private code in Media library on " +
				origin +
				". It expires at " +
				new Date(expiresAt).toISOString() +
				".\n" +
				connection.url.origin +
				" " +
				token +
				"\n",
		);
		return;
	}
	if (command === "photo") {
		if (!path || (options.cloud && options.local)) {
			throw new Error("Provide one photo path and select one target.");
		}
		const data = await readFile(path);
		if (options.cloud) {
			validatePhoto(data);
			const response = await cloudConnection().fetch("/photos", { method: "PUT", body: data });
			print(await response.json());
		} else {
			print(await savePhoto(localBackend().store, data));
		}
		return;
	}
	if (command === "voice") {
		if (!path) {
			throw new Error("Provide a WAV file path.");
		}
		const wav = await readFile(path);
		if (options.cloud) {
			const result = await cloudConnection().fetch("/voice", { method: "PUT", body: wav });
			print(await result.json());
		} else {
			print(await saveVoice(localBackend().store, wav));
		}
		return;
	}
	if (command === "init" || command === "render") {
		const tools = detect();
		const remote = selectCloud(options, tools.ffmpeg) ? cloudConnection() : undefined;
		if (command === "render" && !path) {
			throw new Error("Provide a recipe path");
		}
		if (command === "init" && remote && !options["max-usd"]) {
			throw new Error("Supply --max-usd for a cloud test");
		}
		const result = await render(remote, command === "init" ? example : path, options);
		if (command === "init") {
			const agent = options.claude ? "claude" : tools.codex ? "codex" : "claude";
			const registration =
				!options["no-register"] && tools[agent] ? await register(agent, remote) : null;
			print({ tools, registration, example: result });
		} else {
			print(result);
		}
		return;
	}
	throw new Error("Unknown command. Run sardine --help.");
}
