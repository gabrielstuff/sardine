import { unzipSync } from "fflate";
import { archiveName, siteFiles, siteDirectory } from "../scripts/studio-site.mjs";
import { checkStudio } from "./studio-browser-test.mjs";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { films, frames, fps } from "./films.mjs";
import { resolutions, defaultResolution } from "./domain/render-settings.mjs";
const allSizes = process.argv.includes("--all-sizes");
const supplied = process.argv.slice(2).find((arg) => arg !== "--all-sizes");
const target = supplied ? "out/hosted" : "out/browser";
await mkdir(target, { recursive: true });
async function localPackage() {
	const entries = unzipSync(await readFile(siteDirectory + "/" + archiveName));
	assert.deepEqual(Object.keys(entries).sort(), [...siteFiles].sort());
	for (const [name, data] of Object.entries(entries)) {
		assert.deepEqual(Buffer.from(data), await readFile(siteDirectory + "/" + name), name);
	}
	return entries;
}
const entries = supplied ? null : await localPackage();
const server = createServer((req, res) => {
	const script = req.url === "/app.js";
	if (!script && req.url?.split("?")[0] !== "/") {
		res.writeHead(404);
		res.end();
		return;
	}
	res.setHeader("Content-Type", script ? "application/javascript" : "text/html");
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
	res.end(entries[script ? "app.js" : "index.html"]);
});
if (!supplied) {
	await new Promise((resolve) => {
		server.listen(0, "127.0.0.1", resolve);
	});
}
const url = supplied || "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
	channel: process.env.CHROME_CHANNEL || "chrome",
	headless: true,
});
try {
	const page = await browser.newPage({
		viewport: { width: 1280, height: 910 },
		acceptDownloads: true,
	});
	const errors = [],
		network = [];
	page.on("pageerror", (error) => errors.push(String(error)));
	page.on("request", (r) => {
		if (r.url().startsWith("http")) {
			network.push([r.method(), r.url()]);
		}
	});
	const response = await page.goto(url);
	await page.locator("#make").waitFor();
	assert.match(await page.locator("#make").innerText(), /example/);
	await page.locator("#studio-link").click();
	assert.equal(response.status(), 200);
	await page.waitForSelector("li button");
	assert.equal(await page.locator("li button").count(), films.length);
	assert.equal(await page.locator("#seek").getAttribute("max"), String(frames - 1));
	assert.equal(await page.locator("option").count(), resolutions.length);
	assert.equal(await page.locator("progress").getAttribute("max"), String(frames));
	await page.getByLabel("Play preview").click();
	await page.waitForFunction(() => Number(document.querySelector("input").value) > 3);
	await page.getByLabel("Pause preview").click();
	await page.screenshot({ path: target + "/lab.png", fullPage: true });
	const reports = [];
	for (const film of films) {
		await page.locator('[data-id="' + film.id + '"]').click();
		const requests = network.length;
		await page.locator("#render").click();
		await page.waitForFunction(() => !document.querySelector("#render").disabled, null, {
			timeout: 150_000,
		});
		assert.equal(
			await page.locator("#files a").count(),
			2,
			await page.locator("#status").innerText(),
		);
		await page.waitForFunction(() => document.querySelector("video").readyState >= 2);
		assert.equal(network.length, requests, "Unexpected network call during render");
		for (const [index, suffix] of ["mp4", "json"].entries()) {
			const promise = page.waitForEvent("download");
			await page.locator("#files a").nth(index).click();
			const download = await promise;
			await download.saveAs(target + "/" + film.id + "." + suffix);
		}
		const report = JSON.parse(await readFile(target + "/" + film.id + ".json"));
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
