import { probeMovie } from "../../scripts/probe.ts";
import { z } from "zod";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { cli, cloudConnection, connect } from "../client.ts";
import { saveVoice } from "../jobs.ts";
import { localBackend } from "../local.ts";
import { sampleRate } from "../domain/composition.ts";

await mkdir("out", { recursive: true });
for (const args of [["--help"], ["render", "-h"], ["mcp", "--help"]]) {
	const help = execFileSync(process.execPath, [cli, ...args], { encoding: "utf8" });
	assert.ok(
		z
			.object({ commands: z.array(z.string()) })
			.parse(JSON.parse(help))
			.commands.some((command: string) => command.startsWith("render ")),
	);
}
const directory = await mkdtemp("out/mcp-");
process.env.SARDINE_HOME = join(directory, "private");
const remote = process.argv[2]
	? cloudConnection(process.argv[2], process.env.SARDINE_TOKEN ?? process.env.TOKEN)
	: undefined;
const maxUsd = remote ? 0.015 : undefined;
const connection = await connect(remote);
const { call, client, finish } = connection;
try {
	const catalog = await call("catalog");
	assert.equal(catalog.backend, remote ? "cloud" : "local");
	const tools = (await client.listTools()).tools.map((tool) => tool.name);
	assert.ok(tools.includes("sardine_photo"));
	assert.equal(tools.length, remote ? 17 : 14);
	for (const name of ["list", "import", "save"]) {
		assert.equal(tools.includes("sardine_library_" + name), Boolean(remote));
	}
	const { recipe: draft } = await call("draft", {
		brief: "A mountain hike. The sun sets.",
		aspect: "16:9",
		uhd: true,
		seconds: 4,
	});
	assert.equal(draft.width, 3840);
	assert.equal((await call("validate", { recipe: draft })).frames, 120);
	if (remote) {
		assert.equal((await fetch(remote.url)).status, 401);
		assert.equal(
			(
				await fetch(remote.url, {
					headers: { ...remote.requestInit.headers, Origin: "https://other.invalid" },
				})
			).status,
			403,
		);
		assert.equal((await fetch(remote.url, remote.requestInit)).status, 405);
	}
	// Short signal in a real mono PCM WAV container. No personal data.
	const wav = join(directory, "voice.wav");
	execFileSync("ffmpeg", [
		"-loglevel",
		"error",
		"-f",
		"lavfi",
		"-i",
		"sine=frequency=660:duration=0.25:sample_rate=" + sampleRate,
		"-c:a",
		"pcm_s16le",
		wav,
	]);
	const bytes = await readFile(wav);
	const { voice } = remote
		? z
				.object({ voice: z.string() })
				.parse(await (await remote.fetch("/voice", { method: "PUT", body: bytes })).json())
		: await saveVoice(localBackend().store, bytes);
	const run = crypto.randomUUID().slice(0, 6);
	const recipe = {
		title: "Field report " + run,
		width: 360,
		height: 640,
		fps: 24,
		voice,
		shots: [
			{
				id: "signal",
				title: "Watch the signal",
				label: run,
				ink: "#091E2C",
				graphic: "wave",
				seconds: 1.5,
			},
			{
				id: "time",
				title: "Count the beats",
				label: run,
				seconds: 1.5,
				graphic: "bars",
				values: [2, 4, 6],
			},
		],
	};
	assert.equal((await call("validate", { recipe })).valid, false);
	await assert.rejects(call("create", { recipe: { ...recipe, shots: [] } }));
	const original = await call("create", { recipe });
	await assert.rejects(call("render", { id: original.id, maxUsd }), /repair/);
	const review = await call("review", { id: original.id, repair: true, maxUsd });
	assert.equal(review.fixed.length, 1);
	assert.notEqual(review.id, original.id);
	const id = review.id;
	const { recipe: corrected } = await call("get", { id });
	assert.equal((await call("validate", { recipe: corrected })).valid, true);
	assert.equal((await call("get", { id: original.id })).recipe.shots[0].ink, "#091E2C");
	const quote = await call("estimate", { id });
	assert.equal(quote.missing, 2);
	if (remote) {
		await assert.rejects(call("render", { id }), /maxUsd/);
		await assert.rejects(call("render", { id, maxUsd: 0.000001 }), /maxUsd/);
		await assert.rejects(call("preview", { id, frame: 1 }), /maxUsd/);
	}
	const first = await finish(await call("render", { id, maxUsd }));
	assert.equal(first.completed, 2);
	assert.equal(new Set(first.tasks.map((task) => task.lane)).size, 2);
	assert.ok(
		Math.max(...first.tasks.map((task) => task.startedAt)) <
			Math.min(...first.tasks.map((task) => task.startedAt + task.elapsedMs)),
	);
	if (remote) {
		assert.equal((await fetch(new URL(first.file, remote.url))).status, 401);
	}
	const repeat = await call("render", { id });
	assert.equal(repeat.state, "complete");
	assert.equal(repeat.quote.cached, true);
	assert.equal((await call("status", { jobId: repeat.jobId })).file, first.file);
	const edit = await call("edit", { id, shotId: "time", changes: { title: "Three pairs" } });
	assert.equal((await call("estimate", { id: edit.id })).missing, 1);
	const changed = await finish(await call("render", { id: edit.id, maxUsd }));
	assert.equal(changed.tasks.length, 1);
	assert.equal(changed.tasks[0].shot, "time");
	const silentScore = await call("create", { recipe: { ...corrected, music: 0 } });
	assert.equal((await call("estimate", { id: silentScore.id })).missing, 0);
	const compare = await call("compare", { before: id, after: edit.id, maxUsd });
	assert.deepEqual(compare.changed, ["time"]);
	const storyboard = await call("storyboard", { id, maxUsd });
	assert.equal(storyboard.samples.length, 6);
	const preview = await call("preview", { id, frame: 36, maxUsd });
	for (const [name, report] of Object.entries({ preview, storyboard, review, compare })) {
		assert.equal(report.image.mimeType, "image/jpeg");
		const image = Buffer.from(report.image.data, "base64");
		assert.equal(image.readUInt16BE(), 0xff_d8);
		await writeFile(join(directory, name + ".jpg"), image);
	}
	for (const [name, job] of Object.entries({ first, changed })) {
		const output = join(directory, name + ".mp4");
		await writeFile(
			output,
			remote
				? new Uint8Array(await (await remote.fetch(job.file)).arrayBuffer())
				: await readFile(job.file),
		);
		const {
			streams: [video, audio],
		} = probeMovie(output);
		assert.deepEqual(
			[
				video.codec_name,
				video.width,
				video.height,
				Number(video.nb_frames),
				audio.codec_name,
				Number(audio.sample_rate),
			],
			["h264", 360, 640, 72, "aac", sampleRate],
		);
		assert.equal(Number(video.duration), 3);
		assert.ok(Math.abs(Number(audio.duration) - 3) < 0.025);
		execFileSync("ffmpeg", ["-v", "error", "-xerror", "-i", output, "-f", "null", "-"]);
	}
	await writeFile(
		join(directory, "proof.json"),
		JSON.stringify({ tools, first, changed, repeat }, null, 2),
	);
	process.stdout.write(
		JSON.stringify({
			directory,
			tools: tools.length,
			target: catalog.backend,
			firstMs: first.finishedAt - first.startedAt,
			tasks: first.tasks,
			editedMs: changed.finishedAt - changed.startedAt,
			editedFrames: changed.quote.renderedFrames,
			reused: repeat.quote.reused,
		}) + "\n",
	);
} finally {
	await connection.close();
}
