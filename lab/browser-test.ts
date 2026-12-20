import { renderStats } from "./metrics.ts";
import { verifyStudioArchive } from "../scripts/package-studio.ts";
import { siteDirectory } from "../scripts/studio-site.ts";
import { checkStudio } from "./studio-browser-test.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { parseArgs } from "node:util";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import type { Page } from "playwright-core";
import { films, frames, fps } from "./films.ts";
import { resolutions, defaultResolution } from "./domain/render-settings.ts";
const { values, positionals } = parseArgs({
	options: {
		"all-sizes": { type: "boolean" },
		benchmark: { type: "boolean" },
		width: { type: "string" },
	},
	allowPositionals: true,
});
const allSizes = values["all-sizes"] ?? false;
const [supplied] = positionals;
const passes = values.benchmark ? 3 : 1;
const selectedWidth = values.width ?? String(defaultResolution.width);
const resolution = resolutions.find((size) => String(size.width) === selectedWidth);
assert.ok(resolution, "Select a configured portrait width");
const { width, height } = resolution;
const directory = supplied ? "out/hosted" : "out/browser";
const target = resolution === defaultResolution ? directory : directory + "/" + width;
await mkdir(target, { recursive: true });
const entries = supplied ? null : verifyStudioArchive(siteDirectory);
const server = createServer((req, res) => {
	const route = (req.url ?? "/").split("?")[0].slice(1);
	const name = route === "lab" ? "lab.html" : route || "index.html";
	if (!entries || !Object.hasOwn(entries, name)) {
		res.writeHead(404);
		res.end();
		return;
	}
	res.setHeader(
		"Content-Type",
		(
			{
				js: "application/javascript",
				css: "text/css",
				html: "text/html",
				woff2: "font/woff2",
			} as Record<string, string>
		)[name.split(".").pop() ?? ""] ?? "application/octet-stream",
	);
	for (const line of new TextDecoder()
		.decode(entries._headers)
		.split("\n\n")[0]
		.split("\n")
		.slice(1)) {
		const colon = line.indexOf(":");
		if (colon > 0) {
			res.setHeader(line.slice(0, colon).trim(), line.slice(colon + 1).trim());
		}
	}
	res.end(entries[name]);
});
if (!supplied) {
	await new Promise<void>((resolve) => {
		server.listen(0, "127.0.0.1", resolve);
	});
}
const address = server.address();
const url =
	supplied || (address && typeof address === "object" && "http://127.0.0.1:" + address.port);
assert.ok(url);
const browser = await chromium.launch({
	channel: process.env.CHROME_CHANNEL || "chrome",
	headless: true,
});
try {
	const context = await browser.newContext({
		viewport: { width: 1280, height: 910 },
		acceptDownloads: true,
	});
	const editor = await context.newPage();
	const errors: Array<string> = [],
		network: Array<[string, string]> = [];
	editor.on("pageerror", (error) => errors.push(String(error)));
	context.on("request", (r) => {
		if (r.url().startsWith("http")) {
			network.push([r.method(), r.url()]);
		}
	});
	const response = await editor.goto(url);
	await editor.locator("#make").waitFor();
	assert.match(await editor.locator("#make").innerText(), /Export MP4/);
	await editor.locator("#film-info").waitFor();
	await editor.screenshot({ path: target + "/studio.png", animations: "disabled" });
	assert.deepEqual(
		network.filter(([, resource]) => new URL(resource).origin !== new URL(url).origin),
		[],
		"Studio must load without external requests",
	);
	await editor.locator("#make").click();
	const savedVideo = editor.locator("#links a").first();
	await savedVideo.waitFor({ timeout: 60_000 });
	await editor.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
	const downloads = editor.locator("#links a");
	const sources = () =>
		downloads.evaluateAll((links) => links.map((link) => link.getAttribute("href")));
	const original = await sources();
	assert.equal(original.length, 2);
	await editor.locator("#sequence button").nth(2).click();
	assert.equal(
		await editor.locator("#sequence button").nth(2).getAttribute("aria-current"),
		"true",
	);
	const cursor = editor.locator("#cursor");
	await cursor.fill(String(fps * 2));
	await editor.waitForFunction(() => {
		const video = document.querySelector("video");
		return video?.paused && !video.seeking && Math.abs(video.currentTime - 2) < 0.01;
	});
	assert.deepEqual(await sources(), original);
	const saving = editor.waitForEvent("download");
	await savedVideo.click();
	const example = await saving;
	await example.saveAs(target + "/example.mp4");
	const originalMovie = await readFile(target + "/example.mp4");
	assert.ok(originalMovie.byteLength > 1000);
	await editor.locator("#back").click();
	assert.equal(await cursor.inputValue(), String(fps * 2));
	assert.equal(await downloads.count(), 0);
	// A new export must not depend on the preview cursor or wall clock.
	await editor.locator("#make").click();
	await savedVideo.waitFor({ timeout: 60_000 });
	const secondDownload = editor.waitForEvent("download");
	await savedVideo.click();
	const repeated = await secondDownload;
	const repeatedPath = await repeated.path();
	assert.ok(originalMovie.equals(await readFile(repeatedPath)), "Repeated Studio export changed");
	await editor.locator("#back").click();
	await editor.getByLabel("Play preview").click();
	await editor.getByLabel("Mute soundtrack").click();
	await editor.waitForFunction(
		(start) => Number(document.querySelector<HTMLInputElement>("#cursor")?.value) > start,
		fps * 2 + 3,
	);
	await editor.getByLabel("Enable soundtrack").click();
	await editor.getByLabel("Pause preview").click();
	assert.ok(Number(await cursor.inputValue()) > fps * 2);
	await editor.locator("#sequence button").nth(2).click();
	assert.equal(
		await editor.locator("#sequence button").nth(2).getAttribute("aria-current"),
		"true",
	);
	await editor.getByLabel("Expand preview", { exact: true }).click();
	await editor.keyboard.press("Escape");
	await editor.locator(".presets button").last().click();
	await editor.locator("#backend").selectOption("cpu");
	await editor.locator("#cursor").fill("0");
	assert.equal(
		await editor.locator("#sequence button").first().getAttribute("aria-current"),
		"true",
	);
	const openingLab = context.waitForEvent("page");
	await editor.locator("#studio-link").click();
	const page = await openingLab;
	page.on("pageerror", (error) => errors.push(String(error)));
	assert.equal(await editor.locator("#backend").inputValue(), "cpu", "Preserve the open project");
	assert.equal(response?.status(), 200);
	await page.waitForSelector("li button");
	assert.equal(await page.locator("li button").count(), films.length);
	assert.equal(await page.locator("#seek").getAttribute("max"), String(frames - 1));
	assert.equal(await page.locator("option").count(), resolutions.length);
	assert.equal(await page.locator("progress").getAttribute("max"), String(frames));
	await page.getByLabel("Play preview").click();
	await page.waitForFunction(() => Number(document.querySelector("input")?.value) > 3);
	await page.getByLabel("Pause preview").click();
	await page.screenshot({ path: target + "/lab.png", fullPage: true });
	await page.locator("select").selectOption(selectedWidth);
	async function exportScene(tab: Page, id: string, destination?: string) {
		await tab.locator('[data-id="' + id + '"]').click();
		const requests = network.length;
		await tab.locator("#render").click();
		await tab.waitForFunction(
			() => document.querySelector<HTMLButtonElement>("#render")?.disabled === false,
			null,
			{
				timeout: 150_000,
			},
		);
		assert.equal(
			await tab.locator("#files a").count(),
			2,
			await tab.locator("#status").innerText(),
		);
		await tab.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
		assert.equal(network.length, requests, "Unexpected network call during render");
		async function downloadFile(index: number, extension: string) {
			const pending = tab.waitForEvent("download");
			await tab.locator("#files a").nth(index).click();
			const download = await pending;
			if (destination) {
				await download.saveAs(destination + "/" + id + "." + extension);
			}
			return download.path();
		}
		const movie = await readFile(await downloadFile(0, "mp4"));
		const report = renderStats.parse(
			JSON.parse(await readFile(await downloadFile(1, "json"), "utf8")),
		);
		assert.equal(report.film, id);
		assert.equal(report.frames, frames);
		assert.equal(report.fps, fps);
		assert.equal(report.width, width);
		assert.equal(report.height, height);
		assert.equal(report.bytes, movie.byteLength);
		assert.equal(report.cloudRenderUsd, 0);
		return { ...report, sha256: createHash("sha256").update(movie).digest("hex") };
	}
	const reports = [];
	for (const film of films) {
		const report = await exportScene(page, film.id, target);
		const samplesMs = [report.elapsedMs];
		for (let pass = 1; pass < passes; pass++) {
			const repeat = await exportScene(page, film.id);
			assert.equal(repeat.sha256, report.sha256, film.id + " MP4 changed on pass " + (pass + 1));
			samplesMs.push(repeat.elapsedMs);
		}
		const medianMs = samplesMs.toSorted((a, b) => a - b)[Math.floor(passes / 2)];
		const result = { ...report, samplesMs, medianMs };
		reports.push(result);
		process.stdout.write(JSON.stringify(result) + "\n");
	}
	if (values.benchmark) {
		// Stress the same frame paths after timing so contention cannot skew the median.
		const tabs = await Promise.all(
			Array.from({ length: passes }, async () => {
				const tab = await context.newPage();
				tab.on("pageerror", (error) => errors.push(String(error)));
				await tab.goto(page.url());
				await tab.locator("select").selectOption(selectedWidth);
				return tab;
			}),
		);
		for (const { film, sha256 } of reports) {
			const parallel = await Promise.all(tabs.map((tab) => exportScene(tab, film)));
			for (const result of parallel) {
				assert.equal(result.sha256, sha256, film + " MP4 changed under load");
			}
		}
		await Promise.all(tabs.map((tab) => tab.close()));
	}
	await page.setViewportSize({ width: 390, height: 844 });
	await page.locator("li button").first().click();
	await page.screenshot({ path: target + "/mobile.png", fullPage: true, animations: "disabled" });
	assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
	await checkStudio(page, target, allSizes);
	assert.deepEqual(errors, []);
	await writeFile(
		target + "/results.json",
		JSON.stringify({ browser: browser.version(), reports, network }, null, 2) + "\n",
	);
} finally {
	await browser.close();
	server.close();
}
