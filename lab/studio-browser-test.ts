import { z } from "zod";
import type { Page } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { films } from "./films.ts";
import { studio, fps } from "./domain/studio.ts";

export async function checkStudio(page: Page, target: string, allSizes: boolean) {
	const requests: Array<string> = [];
	page.on("request", (r) => {
		if (r.method() !== "GET") {
			requests.push(r.url());
		}
	});
	await page.locator("#studio-link").click();
	const field = (id: string) => page.locator("#" + id);
	await page.waitForFunction(() => document.querySelector("#film-info")?.textContent);
	assert.equal(await field("make").isEnabled(), true);
	await page.screenshot({
		path: target + "/studio-mobile.png",
		fullPage: true,
		animations: "disabled",
	});
	assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
	await field("length").fill("24");
	await field("make").click();
	await field("cancel").click();
	await page.waitForFunction(
		() =>
			document.querySelector<HTMLButtonElement>("#make")?.disabled === false &&
			!document.querySelector("#cancel"),
	);
	assert.match(await field("state").innerText(), /cancelled/);
	assert.equal(await page.locator("#links a").count(), 0);
	await field("brief").fill("Un coucher de soleil sur la mer");
	assert.equal(await field("make").isEnabled(), true);
	await field("size").selectOption("uhd");
	for (const [shape, [w, h]] of Object.entries(studio.formats)) {
		await field("shape").selectOption(shape);
		assert.equal(
			await field("dimensions").innerText(),
			w * 2 + " × " + h * 2 + " · " + fps + " fps",
		);
	}
	await field("size").selectOption("hd");
	await field("length").fill("7");
	await field("shape").selectOption("9:16");
	await page.getByRole("button", { name: "Reference", exact: true }).click();
	await field("url").fill("https://www.instagram.com/reel/example/");
	await field("read-url").click();
	await field("social").waitFor();
	const edit = {
		duration: 2,
		cuts: [1],
		aspect: "1:1",
		transition: "cut",
		motion: 0.4,
		palette: ["#132437", "#eeeeee", "#ee7623"],
	};
	await field("agent-reply").fill(JSON.stringify(edit));
	await field("url").fill("https://www.instagram.com/reel/another/");
	assert.equal(await field("social").count(), 0);
	await field("read-url").click();
	assert.equal(await field("agent-reply").inputValue(), "");
	// A long opening shot followed by rapid cuts exposes fixed-width gaps.
	const cuts = Array.from({ length: 35 }, (_, i) => 12 + i / 2);
	await field("agent-reply").fill(JSON.stringify({ ...edit, duration: 30, cuts }));
	await field("use-reply").click();
	await page.locator("#sequence button").nth(1).click();
	const active = await page.locator('#sequence [aria-current="true"]').boundingBox();
	const needle = await page.locator(".needle").boundingBox();
	assert.ok(needle && active);
	const center = needle.x + needle.width / 2;
	assert.ok(center >= active.x && center < active.x + active.width);
	await field("read-url").click();
	await field("agent-reply").fill(JSON.stringify(edit));
	await field("use-reply").click();
	assert.equal(await field("shape").inputValue(), "1:1");
	assert.equal(await field("length").isDisabled(), true);
	const referenceDownload = page.waitForEvent("download");
	await field("save-project").click();
	const referenceProject = target + "/studio-reference.json";
	await (await referenceDownload).saveAs(referenceProject);
	await field("clear-reference").click();
	assert.equal(await field("length").inputValue(), "7");
	assert.equal(await field("shape").inputValue(), "9:16");
	await field("length").fill("11");
	await field("project-file").setInputFiles(referenceProject);
	await field("clear-reference").waitFor();
	assert.equal(await field("length").inputValue(), "2");
	assert.equal(await field("shape").inputValue(), "1:1");
	await page.getByRole("button", { name: "Reference", exact: true }).click();
	assert.equal(await field("url").inputValue(), "");
	await field("clear-reference").click();
	assert.equal(await field("length").inputValue(), "7");
	assert.equal(await field("shape").inputValue(), "9:16");
	await field("video-file").setInputFiles(target + "/" + films[0].id + ".mp4");
	await field("cancel-read").click();
	await field("cancel-read").waitFor({ state: "hidden" });
	assert.match(await field("feedback").innerText(), /cancelled/);
	await field("video-file").setInputFiles(target + "/" + films[0].id + ".mp4");
	await field("clear-reference").waitFor();
	assert.equal(await field("shape").inputValue(), "9:16");
	await field("clear-reference").click();
	await field("length").fill("2");
	await field("shape").selectOption("1:1");
	await page.getByRole("button", { name: "Story", exact: true }).click();
	await field("brief").fill("Photos");
	await page.getByRole("button", { name: "Photos", exact: true }).click();
	const duplicate = {
		name: "repeat.png",
		mimeType: "image/png",
		buffer: await readFile(target + "/lab.png"),
	};
	await field("photos").setInputFiles([duplicate, duplicate]);
	assert.match(await field("project-error").innerText(), /Rename repeat\.png/);
	assert.equal(await page.locator(".thumb").count(), 0);
	await field("photos").setInputFiles([target + "/lab.png", target + "/mobile.png"]);
	await page.locator(".thumb").nth(1).waitFor();
	await field("photos").setInputFiles(target + "/lab.png");
	assert.match(await field("project-error").innerText(), /Rename lab\.png/);
	assert.equal(await page.locator(".thumb").count(), 2);
	await page.getByLabel("Move left photo 2").click();
	assert.equal(
		await page.locator(".thumb canvas").first().getAttribute("aria-label"),
		"mobile.png",
	);
	assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
	await field("make").click();
	await page.waitForFunction(
		() =>
			document.querySelector<HTMLButtonElement>("#make")?.disabled === false &&
			!document.querySelector("#cancel"),
		null,
		{
			timeout: 60_000,
		},
	);
	assert.equal(await page.locator("#links a").count(), 2, await field("state").innerText());
	await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
	assert.deepEqual(
		await page.locator("video").evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight]),
		[1080, 1080],
	);
	const saving = page.waitForEvent("download");
	await page.locator("#links a").last().click();
	const download = await saving;
	await download.saveAs(target + "/studio.json");
	const report = z
		.object({ photos: z.array(z.string()), frames: z.number() })
		.parse(JSON.parse(await readFile(target + "/studio.json", "utf8")));
	assert.deepEqual(report.photos, ["mobile.png", "lab.png"]);
	assert.equal(report.frames, 2 * fps);
	await field("back").click();
	await page.getByLabel("Remove photo 1").click();
	assert.equal(await page.locator(".thumb").count(), 1);
	assert.equal(await page.locator("#links a").count(), 0);
	await field("project-file").setInputFiles(target + "/studio.json");
	await field("restore").waitFor();
	await field("originals").setInputFiles(target + "/lab.png");
	await field("project-error").waitFor();
	assert.match(await field("project-error").innerText(), /mobile.png/);
	assert.equal(await page.locator(".thumb").count(), 1);
	await field("originals").setInputFiles([target + "/lab.png", target + "/mobile.png"]);
	await field("restore").waitFor({ state: "hidden" });
	assert.equal(
		await page.locator(".thumb canvas").first().getAttribute("aria-label"),
		"mobile.png",
	);
	assert.equal(await page.locator(".thumb").count(), 2);
	await field("sound").uncheck();
	await field("make").click();
	await page.waitForFunction(
		() =>
			document.querySelector<HTMLButtonElement>("#make")?.disabled === false &&
			!document.querySelector("#cancel"),
	);
	assert.match(await field("state").innerText(), /silent$/);
	assert.equal(await page.locator("#links a").count(), 2);
	if (allSizes) {
		await field("back").click();
		await field("sound").check();
		await field("length").fill("1");
		const reports = [];
		for (const [shape, [width, height]] of Object.entries(studio.formats)) {
			for (const factor of [1, 2]) {
				await field("shape").selectOption(shape);
				await field("size").selectOption(factor === 1 ? "hd" : "uhd");
				await field("make").click();
				await page.waitForFunction(
					() =>
						document.querySelector<HTMLButtonElement>("#make")?.disabled === false &&
						!document.querySelector("#cancel"),
					null,
					{
						timeout: 60_000,
					},
				);
				assert.equal(await page.locator("#links a").count(), 2, await field("state").innerText());
				await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2);
				const result = await page
					.locator("video")
					.evaluate((video: HTMLVideoElement) => [video.videoWidth, video.videoHeight]);
				assert.deepEqual(result, [width * factor, height * factor]);
				reports.push({ shape, width: result[0], height: result[1] });
				await field("back").click();
			}
		}
		process.stdout.write(JSON.stringify({ studio: reports }) + "\n");
	}
	assert.deepEqual(requests, []);
}
