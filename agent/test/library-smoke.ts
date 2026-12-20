import { probeMovie } from "../../scripts/probe.ts";
import { z } from "zod";
// Explicit, opt-in test. Use three public photos. The agent cache persists.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { chromium } from "playwright-core";
import { cli, cloudConnection, connect } from "../client.ts";
import { libraryOrigin } from "../../lab/domain/library.ts";
import { dimensions, fps } from "../../lab/domain/studio.ts";

const report = (...values: Array<unknown>) => process.stdout.write(values.join(" ") + "\n");
const [, , studio, allowance, ...photos] = process.argv;
const origin = libraryOrigin(studio);
const maxUsd = Number(allowance);
assert.ok(maxUsd > 0 && maxUsd <= 0.025, "Set a per-call allowance up to $0.025.");
assert.equal(photos.length, 3, "Supply three distinct public photos.");
const remote = cloudConnection();
const command = (...args: Array<string>) =>
	execFileSync(process.execPath, [cli, ...args], { encoding: "utf8" });
const code = command("library", "--studio", origin).trim().split("\n").at(-1);
assert.ok(code);
const grant = "Bearer " + code.split(" ")[1];
const headers = { Origin: origin, Authorization: grant };
const library = (path = "", method = "GET") =>
	fetch(remote.url.origin + "/library" + path, { method, headers, redirect: "error" });
assert.equal((await fetch(remote.url, { headers })).status, 401);
assert.equal(
	(
		await fetch(remote.url.origin + "/library", {
			headers: { ...headers, Origin: "https://other.invalid" },
		})
	).status,
	401,
);
assert.equal((await library()).status, 200);
await mkdir("out", { recursive: true });
const out = await mkdtemp("out/library-");
const seconds = 3;
const brief = "Islande\nFace à face\nSur la route";
const snapshots = new Set();

function verifyFile(path: string, aspect: string) {
	const { width, height } = dimensions(aspect);
	const {
		streams: [video, audio],
	} = probeMovie(path);
	assert.deepEqual(
		[video.codec_name, video.width, video.height, Number(video.nb_frames), audio.codec_name],
		["h264", width, height, seconds * fps, "aac"],
	);
	execFileSync("ffmpeg", ["-v", "error", "-xerror", "-i", path, "-f", "null", "-"]);
}
async function render(
	{ call, finish }: Awaited<ReturnType<typeof connect>>,
	id: string,
	aspect: string,
) {
	const { recipe } = await call("get", { id });
	assert.equal(recipe.photoIds?.length, photos.length);
	assert.equal((await call("validate", { recipe })).valid, true);
	const quote = await call("estimate", { id });
	report(aspect, "estimate", quote.projectedComputeUsd, "missing", quote.missing);
	const review = await call("review", { id, maxUsd });
	assert.equal(review.image.mimeType, "image/jpeg");
	await writeFile(
		join(out, aspect.replace(":", "x") + ".jpg"),
		Buffer.from(review.image.data, "base64"),
	);
	const result = await finish(await call("render", { id, maxUsd }));
	assert.equal((await fetch(new URL(result.file, remote.url))).status, 401);
	const repeat = await call("render", { id });
	assert.equal(repeat.quote.cached, true);
	assert.equal(repeat.file, result.file);
	const file = join(out, aspect.replace(":", "x") + ".mp4");
	await writeFile(file, new Uint8Array(await (await remote.fetch(result.file)).arrayBuffer()));
	verifyFile(file, aspect);
	report(file, seconds * fps, "frames", result.finishedAt - result.startedAt, "ms");
	return file;
}

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
const page = await browser.newPage({
	viewport: { width: 1360, height: 910 },
	acceptDownloads: true,
});
const errors: Array<string> = [];
let transfers = 0;
page.on("pageerror", (error) => errors.push(error.message));
page.on("request", (request) => {
	if (request.url().startsWith("http") && new URL(request.url()).origin !== origin) {
		transfers++;
	}
});
const field = (id: string) => page.locator("#" + id);
const card = (id: string) => page.locator('[data-snapshot="' + id + '"]');
const action = (id: string, name: string) => card(id).locator('[data-action="' + name + '"]');
async function openLibrary() {
	await field("library").click();
	await page.locator("#library-use-code,#library-code").waitFor();
	if (await field("library-use-code").isVisible()) {
		await field("library-use-code").click();
	}
	await field("library-code").fill(String(code));
	await field("library-connect").click();
	await field("library-save").waitFor();
}
async function checkPlayback(id: string, expected: string) {
	await action(id, "preview").click();
	const video = card(id).locator("video");
	await video.waitFor();
	await page.waitForFunction(
		() => (document.querySelector<HTMLVideoElement>("#library-list video")?.readyState ?? 0) >= 2,
	);
	const downloading = page.waitForEvent("download");
	await action(id, "download").click();
	const downloaded = await (await downloading).path();
	assert.ok((await readFile(downloaded)).equals(await readFile(expected)));
}
async function shareAndRevoke(id: string) {
	await action(id, "share").click();
	const link = action(id, "share-url");
	const url = await link.inputValue();
	assert.ok(url.startsWith(remote.url.origin + "/watch/" + id + "/"));
	const range = await fetch(url, { headers: { Range: "bytes=4-7" }, redirect: "error" });
	assert.equal(range.status, 206);
	assert.equal(await range.text(), "ftyp");
	const refresh = page.waitForResponse(
		(response) =>
			response.url() === remote.url.origin + "/library" && response.request().method() === "GET",
	);
	await field("library-refresh").click();
	await refresh;
	await page.locator("#library-refresh:not(:disabled)").waitFor();
	assert.ok(await link.isVisible());
	await action(id, "revoke").click();
	await link.waitFor({ state: "hidden" });
	assert.equal((await fetch(url, { method: "HEAD" })).status, 404);
}
async function verifyStudio() {
	await page.goto(origin);
	assert.equal(new URL(page.url()).origin, origin);
	await field("brief").fill(brief);
	await field("shape").selectOption("9:16");
	await field("length").fill(String(seconds));
	await field("look").selectOption("collage");
	await page.getByRole("button", { name: "Photos", exact: true }).click();
	await field("photos").setInputFiles(photos);
	await page.locator(".thumb").nth(2).waitFor();
	await field("make").click();
	const link = page.locator("#links a").first();
	await link.waitFor({ timeout: 60_000 });
	const saving = page.waitForEvent("download");
	await link.click();
	const file = join(out, "studio.mp4");
	await (await saving).saveAs(file);
	verifyFile(file, "9:16");
	assert.equal(transfers, 0, "Free mode made an external request.");
	report("Free export verified. No off-site requests.");
	await openLibrary();
	const name = "Library test " + crypto.randomUUID().slice(0, 8);
	await field("library-name").fill(name);
	await field("library-days").fill("1");
	await field("library-save").click();
	const item = page.locator("#library-list li").filter({ hasText: name });
	await item.or(field("library-error")).waitFor({ timeout: 60_000 });
	assert.equal(await field("library-error").count(), 0);
	const id = await item.getAttribute("data-snapshot");
	assert.ok(id);
	snapshots.add(id);
	assert.equal(
		(await fetch(remote.url.origin + "/library/" + id + "/video", { headers: { Origin: origin } }))
			.status,
		401,
	);
	await checkPlayback(id, file);
	await shareAndRevoke(id);
	await page.reload();
	await page.setViewportSize({ width: 390, height: 844 });
	await openLibrary();
	assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
	await action(id, "open").click();
	await page.locator(".thumb").nth(2).waitFor();
	assert.deepEqual(
		await page
			.locator(".thumb canvas")
			.evaluateAll((nodes) => nodes.map((el) => el.getAttribute("aria-label"))),
		photos.map((path) => basename(path)),
	);
	assert.equal(await field("look").inputValue(), "collage");
	report("Studio save, private playback, sharing, revocation and mobile restore verified.");
	return id;
}
async function verifyAgent(snapshotId: string) {
	const connection = await connect(remote);
	const { call } = connection;
	try {
		const { items } = await call("library_list");
		assert.ok(items.some((item) => item.id === snapshotId && item.video && item.photoCount === 3));
		const imported = await call("library_import", { snapshotId });
		await render(connection, imported.id, "9:16");
		const photoIds = [];
		for (const path of photos) {
			const base64 = (await readFile(path)).toString("base64");
			photoIds.push((await call("photo", { base64 })).id);
		}
		assert.equal(
			z.object({ id: z.string() }).parse(JSON.parse(command("photo", photos[0], "--cloud"))).id,
			photoIds[0],
		);
		assert.equal(new Set(photoIds).size, photos.length);
		const { recipe } = await call("draft", {
			brief,
			seconds,
			aspect: "16:9",
			look: "collage",
			photoIds,
		});
		const { id } = await call("create", { recipe });
		const file = await render(connection, id, "16:9");
		const saved = await call("library_save", {
			id,
			name: "MCP test " + crypto.randomUUID().slice(0, 8),
			days: 1,
		});
		snapshots.add(saved.id);
		const copy = await call("library_import", { snapshotId: saved.id });
		assert.equal(copy.id, id);
		await page.setViewportSize({ width: 1360, height: 910 });
		await field("library").click();
		await field("library-refresh").click();
		await checkPlayback(saved.id, file);
		await shareAndRevoke(saved.id);
		await action(saved.id, "open").click();
		await field("library-list").waitFor({ state: "hidden" });
		assert.equal(await field("shape").inputValue(), "16:9");
		assert.equal(await field("length").isDisabled(), false);
		assert.equal(await page.locator(".thumb").count(), photos.length);
		await field("library").click();
		const name = "Draft test " + crypto.randomUUID().slice(0, 8);
		await field("library-name").fill(name);
		await field("library-save").click();
		const draft = page.locator("#library-list li").filter({ hasText: name });
		await draft.waitFor({ timeout: 60_000 });
		const draftId = await draft.getAttribute("data-snapshot");
		assert.ok(draftId);
		snapshots.add(draftId);
		assert.equal((await library("/" + draftId + "/video")).status, 404);
		assert.equal((await library("/" + draftId + "/share", "POST")).status, 404);
		for (const key of [draftId, saved.id, snapshotId]) {
			await action(key, "delete").click();
			await action(key, "confirm-delete").click();
			await card(key).waitFor({ state: "detached" });
			assert.equal((await library("/" + key)).status, 404);
			snapshots.delete(key);
		}
		await field("library-disconnect").click();
		await field("library-code").waitFor();
	} finally {
		await connection.close();
	}
}

try {
	const id = await verifyStudio();
	await verifyAgent(id);
	assert.deepEqual(errors, []);
	report("MCP imports, private cloud renders, cache hits, downloads and deletion verified.", out);
} catch (error) {
	report(
		"Last Studio status:",
		await page.locator("#library-error,#library-status,#feedback").allTextContents(),
		errors,
	);
	throw error;
} finally {
	await browser.close();
	for (const id of snapshots) {
		await library("/" + id, "DELETE");
	}
}
