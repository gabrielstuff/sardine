// Exercise the same linker that supplies Cloudflare's virtual files.
import { readFile, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { parse, join as pathJoin } from "node:path";
import { text as readText } from "node:stream/consumers";
import { link, unpack } from "../../src/mp4.ts";

const [output, ...paths] = process.argv.slice(2);
const read = (file) => readFile(new URL(file, import.meta.url), "utf8");
const buffers = await Promise.all(paths.map((path) => readFile(path)));
const inputs = paths.map((key, i) => {
	const { meta, data } = unpack(buffers[i]);
	return { asset: { ...meta, key }, data };
});
const recipe = await readText(process.stdin);
if (recipe) {
	const template = await read("./studio.html");
	const linker = stripTypeScriptTypes(await read("../../src/mp4.ts"));
	const editor = await read("./studio.mjs");
	// Only base64 enters the inline module, even for an untrusted caption.
	const payload = JSON.stringify({
		cut: Buffer.from(recipe).toString("base64"),
		parts: buffers.map((b) => b.toString("base64")),
	});
	const script = [linker, editor, "createStudio(" + payload + ", link, unpack);"].join("\n");
	const { dir, name } = parse(output);
	await writeFile(
		pathJoin(dir, name + ".html"),
		template.replace("/* STUDIO */", () => script),
	);
}
const media = new Map(inputs.map(({ asset, data }) => [asset.key, data]));
const bed = inputs.pop().asset;
const shots = inputs.map(({ asset }) => ({ asset, frames: asset.duration }));
const { header, parts } = link(shots, bed);
await writeFile(
	output,
	Buffer.concat([
		header,
		...parts.map(({ key, offset, length }) => media.get(key).subarray(offset, offset + length)),
	]),
);
