import { z } from "zod";
import { expect, it } from "vite-plus/test";
import { cp, mkdtemp, rm, writeFile, copyFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createCanvas } from "../agent/engine/canvas.ts";
import {
	sceneIds,
	isScenePath,
	validateSceneIds,
	frames,
	sampleRate,
	seconds,
} from "./domain/render-settings.ts";
import { containerCost } from "./domain/container-cost.ts";
import { films, paint, score } from "./films.ts";
import settings from "../sardine.config.json" with { type: "json" };

it("uses the same scene IDs for drawing and Worker routes", () => {
	expect(films.map((film) => film.id)).toEqual(sceneIds);
	for (const id of sceneIds) {
		expect(isScenePath("/" + id)).toBe(true);
		expect(isScenePath("/" + id + "/")).toBe(false);
	}
	for (const ids of [[], ["one", "one"], ["../one"], ["ready"], ["usage"], ["results"], ["a/b"]]) {
		expect(() => validateSceneIds(ids)).toThrow();
	}
});

it("renders each scene at both ends of the timeline", () => {
	const canvas = createCanvas(180, 320);
	for (const film of films) {
		expect(score(film).length).toBe(sampleRate * seconds);
		paint(canvas, film, 0);
		paint(canvas, film, frames - 1);
		expect(() => paint(canvas, film, frames)).toThrow("Invalid frame");
	}
});

it("draws the same pixels after seeking through other scenes", () => {
	const canvas = createCanvas(180, 320);
	const sample = Math.floor(frames / 3);
	const reference = films.map((film) => {
		paint(canvas, film, sample);
		return Buffer.from(canvas.data());
	});
	for (const [index, film] of [...films.entries()].reverse()) {
		paint(canvas, film, frames - 1);
		paint(canvas, film, sample);
		expect(reference[index].equals(canvas.data()), film.id).toBe(true);
	}
});

it("allows additions, deletions and reordering without changing another soundtrack", async () => {
	// Load each catalog in a fresh Node process, including its JSON and dynamic scene imports.
	const directory = await mkdtemp(join(tmpdir(), "sardine-catalog-"));
	try {
		const fixture = join(directory, "lab");
		await cp("lab/domain", join(fixture, "domain"), { recursive: true });
		await cp("lab/scenes", join(fixture, "scenes"), { recursive: true });
		await copyFile("lab/films.ts", join(fixture, "films.ts"));
		let addedId = "test-film";
		while (sceneIds.includes(addedId)) {
			addedId += "-new";
		}
		const addedPath = join(fixture, "scenes", addedId + ".ts");
		await copyFile(join(fixture, "scenes", sceneIds[0] + ".ts"), addedPath);
		const audio = films.map((film) => createHash("sha256").update(score(film)).digest("hex"));
		async function readCatalog(ids: ReadonlyArray<string>) {
			await writeFile(
				join(directory, "sardine.config.json"),
				JSON.stringify({ ...settings, portrait: { ...settings.portrait, sceneIds: ids } }),
			);
			return z
				.object({ ids: z.array(z.string()), enabled: z.boolean(), audio: z.array(z.string()) })
				.parse(
					JSON.parse(
						execFileSync(
							process.execPath,
							[
								"--input-type=module",
								"-e",
								`
 import {createHash} from "node:crypto";
 import {films,score} from "./lab/films.ts";
 import {isScenePath} from "./lab/domain/render-settings.ts";
 process.stdout.write(JSON.stringify({
 ids: films.map(f=>f.id),
 enabled:isScenePath("/"+process.argv[1]),
 audio:films.map(f=>createHash("sha256").update(score(f)).digest("hex"))
 }));
 `,
								addedId,
							],
							{ cwd: directory, encoding: "utf8" },
						),
					),
				);
		}
		const expanded = [addedId, ...sceneIds.toReversed()];
		expect(await readCatalog(expanded)).toEqual({
			ids: expanded,
			enabled: true,
			audio: [audio[0], ...audio.toReversed()],
		});
		await rm(addedPath);
		expect(await readCatalog(sceneIds)).toEqual({ ids: sceneIds, enabled: false, audio });
	} finally {
		await rm(directory, { force: true, recursive: true });
	}
});

it("prices binary memory and decimal disk with the captured rates", () => {
	const cost = containerCost(
		{ cpuTimeSec: 2, allocatedMemory: 3 * 2 ** 30, allocatedDisk: 4e9 },
		{ cpu: 5, memory: 7, disk: 11 },
	);
	expect(cost).toEqual({ gibSeconds: 3, gbSeconds: 4, grossUsd: 75 });
});
