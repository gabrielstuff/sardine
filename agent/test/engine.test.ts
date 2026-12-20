import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { it, expect } from "vitest";
import { draftFilm } from "../../lab/domain/studio.ts";
import { compose, plan } from "../domain/composition.ts";
import { execute } from "../engine/http.ts";

const packet = (header: object) => Buffer.from(JSON.stringify(header) + "\n");

it("renders a pixel preview, encodes the planned chunk and decodes the assembled MP4", async () => {
	const movie = compose({
		...draftFilm({ brief: "Ocean", look: "pixel", aspect: "16:9", seconds: 1 }),
		width: 320,
		height: 180,
	});
	const image = await execute("/image", packet({ movie, frame: 2 }));
	assert.ok(typeof image === "string");
	expect(image).toContain("image/jpeg");
	const { width, height, fps } = movie;
	const { parts } = await plan(movie, () => false);
	expect(parts).toHaveLength(1);
	const [part] = parts;
	async function render() {
		const video = await execute("/chunk", packet({ width, height, fps, part }));
		assert.ok(Buffer.isBuffer(video));
		const film = await execute(
			"/assemble",
			Buffer.concat([packet({ movie, voiceLength: 0 }), video]),
		);
		assert.ok(Buffer.isBuffer(film));
		return film;
	}
	const film = await render();
	assert.ok(film.equals(await render()), "Repeated native export changed");
	const frames = execFileSync(
		"ffmpeg",
		["-nostdin", "-v", "error", "-xerror", "-i", "pipe:0", "-an", "-f", "framemd5", "-"],
		{ input: film, encoding: "utf8" },
	);
	expect(
		frames
			.trim()
			.split("\n")
			.filter((line) => !line.startsWith("#")),
	).toHaveLength(fps);
	await expect(
		execute("/chunk", packet({ width, height, fps, part: { ...part, count: part.frames + 1 } })),
	).rejects.toThrow();
	await expect(execute("/assemble", packet({ movie, voiceLength: 1 }))).rejects.toThrow(
		/assembly data/,
	);
}, 20_000);
