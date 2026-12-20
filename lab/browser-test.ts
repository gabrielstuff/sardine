import { renderStats } from "./metrics.ts";
import { verifyStudioArchive } from "../scripts/package-studio.ts";
import { siteDirectory } from "../scripts/studio-site.ts";
import { checkStudio } from "./studio-browser-test.ts";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { films, frames, fps } from "./films.ts";
import { resolutions, defaultResolution } from "./domain/render-settings.ts";
const allSizes = process.argv.includes("--all-sizes");
const supplied = process.argv.slice(2).find((arg) => arg !== "--all-sizes");
const target = supplied ? "out/hosted" : "out/browser";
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
	const editor = await browser.newPage({
		viewport: { width: 1280, height: 910 },
		acceptDownloads: true,
	});
	const errors: Array<string> = [],
		network: Array<[string, string]> = [];
	editor.on("pageerror", (error) => errors.push(String(error)));
	editor.context().on("request", (r) => {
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
	const openingLab = editor.context().waitForEvent("page");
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
	const reports = [];
	for (const film of films) {
		await page.locator('[data-id="' + film.id + '"]').click();
		const requests = network.length;
		await page.locator("#render").click();
		await page.waitForFunction(
			() => document.querySelector<HTMLButtonElement>("#render")?.disabled === false,
			null,
			{
				timeout: 150_000,
			},
		);
		assert.equal(
			await page.locator("#files a").count(),
			2,
			await page.locator("#status").innerText(),
		);
		await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
		assert.equal(network.length, requests, "Unexpected network call during render");
		for (const [index, suffix] of ["mp4", "json"].entries()) {
			const promise = page.waitForEvent("download");
			await page.locator("#files a").nth(index).click();
			const download = await promise;
			await download.saveAs(target + "/" + film.id + "." + suffix);
		}
		const report = renderStats.parse(
			JSON.parse(await readFile(target + "/" + film.id + ".json", "utf8")),
		);
		assert.equal(report.film, film.id);
		assert.equal(report.frames, frames);
		assert.equal(report.fps, fps);
		assert.equal(report.width, defaultResolution.width);
		assert.equal(report.height, defaultResolution.height);
		assert.equal(report.bytes, (await readFile(target + "/" + film.id + ".mp4")).byteLength);
		assert.equal(report.cloudRenderUsd, 0);
		reports.push(report);
		process.stdout.write(JSON.stringify(report) + "\n");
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
