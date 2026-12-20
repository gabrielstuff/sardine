import { z } from "zod";
import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { dirname, resolve } from "node:path";

const movieReport = z.looseObject({
	path: z.string(),
	frames: z.number(),
	samples: z.number(),
	bytes: z.number(),
	indexBytes: z.number(),
	rendered: z.number(),
});
const importedAsset = z.looseObject({ id: z.string() });
const recipeFile = z.looseObject({
	audioFile: z.string().optional(),
	audio: z.string().optional(),
	shots: z.array(z.looseObject({ file: z.string().optional(), asset: z.string().optional() })),
});
const base = new URL(process.env.SARDINE_URL ?? "http://localhost:5173");
if (!process.env.TOKEN) {
	throw new Error("Set TOKEN or create .dev.vars first.");
}
if (base.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)) {
	throw new Error("Use HTTPS outside localhost.");
}

export async function api(path: string, body?: BodyInit | null, headers = {}) {
	const response = await fetch(new URL(path, base), {
		method: body ? "POST" : "GET",
		body,
		headers: { ...headers, Authorization: "Bearer " + process.env.TOKEN },
		redirect: "error",
	});
	if (!response.ok) {
		throw new Error(`${response.status} ${await response.text()}`);
	}
	return response;
}

export async function submit(recipe: unknown) {
	return movieReport.parse(
		await (
			await api("/movies", JSON.stringify(recipe), { "Content-Type": "application/json" })
		).json(),
	);
}

export async function download(movie: { path: string }, filename: string) {
	const response = await api(movie.path);
	if (!response.body) {
		throw new Error("Missing movie response");
	}
	await pipeline(response.body, createWriteStream(filename));
}

export async function importFile(kind: "audio" | "video", path: string) {
	return importedAsset.parse(await (await api("/assets/" + kind, await readFile(path))).json());
}

export async function render(filename: string, output: string) {
	const recipe = recipeFile.parse(JSON.parse(await readFile(filename, "utf8")));
	const imports = new Map<string, { id: string }>();
	const local = async (kind: "audio" | "video", path: string) => {
		const key = kind + "/" + path;
		const media = imports.get(key) ?? (await importFile(kind, resolve(dirname(filename), path)));
		imports.set(key, media);
		return media.id;
	};
	if (recipe.audioFile) {
		recipe.audio = await local("audio", recipe.audioFile);
		delete recipe.audioFile;
	}
	for (const shot of recipe.shots) {
		if (shot.file) {
			shot.asset = await local("video", shot.file);
			delete shot.file;
		}
	}
	const movie = await submit(recipe);
	await download(movie, output);
	return movie;
}
