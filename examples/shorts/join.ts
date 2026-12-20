// Exercise the same linker that supplies Cloudflare's virtual files.
import { readFile, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { parse, join as pathJoin } from "node:path";
import { text as readText } from "node:stream/consumers";
import { createStudio } from "./studio.ts";
import { linkMovie, unpack } from "../../src/domain/link-movie.ts";

// The offline study owns the timing of its pre-rendered tracks.
const [output, frameRate, sampleRate, frameCount, ...paths] = process.argv.slice(2);
const movieFormat = {
	rate: Number(sampleRate),
	ticks: Number(sampleRate) / Number(frameRate),
	maxShots: paths.length - 1,
	maxMovieSeconds: Number(frameCount) / Number(frameRate),
};
if (!Object.values(movieFormat).every((value) => Number.isSafeInteger(value) && value > 0)) {
	throw new Error("Invalid study format");
}
const link = linkMovie.bind(null, movieFormat);
const read = (file: string) => readFile(new URL(file, import.meta.url), "utf8");
const buffers = await Promise.all(paths.map((path) => readFile(path)));
const inputs = paths.map((key, i) => {
	const { meta, data } = unpack(buffers[i]);
	return { asset: { ...meta, key }, data };
});
const recipe = await readText(process.stdin);
if (recipe) {
	const template = await read("./studio.html");
	const linker = stripTypeScriptTypes(await read("../../src/domain/link-movie.ts"));
	const editor = stripTypeScriptTypes(await read("./studio.ts"));
	// Only base64 enters the inline module, even for an untrusted caption.
	const payload = JSON.stringify({
		cut: Buffer.from(recipe).toString("base64"),
		parts: buffers.map((b) => b.toString("base64")),
	});
	const script = [
		linker,
		editor,
		createStudio.name +
			"(" +
			payload +
			", linkMovie.bind(null," +
			JSON.stringify(movieFormat) +
			"), unpack);",
	].join("\n");
	const { dir, name } = parse(output);
	await writeFile(
		pathJoin(dir, name + ".html"),
		template.replace("/* STUDIO */", () => script),
	);
}
const media = new Map(inputs.map(({ asset, data }) => [asset.key, data]));
const bed = inputs.pop()?.asset;
if (!bed || bed.kind !== "audio") {
	throw new Error("Missing audio bed");
}
const shots = inputs.map(({ asset }) => ({ asset, frames: asset.duration }));
const { header, parts } = link(shots, bed);
await writeFile(
	output,
	Buffer.concat([
		header,
		...parts.map(({ key, offset, length }) => {
			const track = media.get(key);
			if (!track) {
				throw new Error("Missing movie part");
			}
			return track.subarray(offset, offset + length);
		}),
	]),
);
