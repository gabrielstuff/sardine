import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { dirname, resolve } from "node:path";

const base = new URL(process.env.SARDINE_URL ?? "http://localhost:5173");
if (!process.env.TOKEN) {
	throw new Error("Set TOKEN or create .dev.vars first.");
}
if (base.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)) {
	throw new Error("Use HTTPS outside localhost.");
}

export async function api(path, body, headers = {}) {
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

export async function submit(recipe) {
	return (
		await api("/movies", JSON.stringify(recipe), { "Content-Type": "application/json" })
	).json();
}

export async function download(movie, filename) {
	const response = await api(movie.path);
	await pipeline(response.body, createWriteStream(filename));
}

export async function importFile(kind, path) {
	return (await api("/assets/" + kind, await readFile(path))).json();
}

export async function render(filename, output) {
	const recipe = JSON.parse(await readFile(filename, "utf8"));
	const imports = new Map();
	const local = async (kind, path) => {
		const key = kind + "/" + path;
		if (!imports.has(key)) {
			imports.set(key, await importFile(kind, resolve(dirname(filename), path)));
		}
		return imports.get(key).id;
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
