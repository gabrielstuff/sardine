import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? "chrome" });
try {
	const page = await browser.newPage();
	const errors: Array<string> = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto(pathToFileURL(resolve("out/clean.html")).href);
	await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
	const fields = page.locator("#cues input");
	assert.equal(await fields.count(), 9);
	const save = async (name: string, expected: number) => {
		const path = resolve("out", name + ".mp4");
		const download = page.waitForEvent("download");
		await page.locator("#render").click();
		await (await download).saveAs(path);
		const status = await page.locator("#state").innerText();
		assert.ok(status.includes(expected + " rendered"), status);
		return path;
	};
	const original = await save("shorts-original", 9);
	await fields.nth(4).fill("Only two exceed 100 seconds.");
	const edit = await save("shorts-edit", 1);
	assert.deepEqual(errors, []);
	execFileSync(process.execPath, ["examples/shorts/verify.ts", "--browser", original, edit], {
		stdio: "inherit",
	});
} finally {
	await browser.close();
}
