import type { Backend, Store } from "./backend.ts";
import type { PhotoRequest } from "./domain/photos.ts";
import { homedir } from "node:os";
import { mkdir, readFile, rename, writeFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readVoice } from "./domain/voice.ts";
import { voicePath, localStatusStore, publicStatus } from "./jobs.ts";
import { preview, storyboard } from "./engine/picture.ts";
import { encodeChunk, assemble } from "./engine/render.ts";
import { loadPhotos } from "./engine/photos.ts";
import { photoPath } from "./domain/photos.ts";

export function localBackend(
	directory = process.env.SARDINE_HOME ?? resolve(homedir(), ".sardine"),
): Backend {
	const root = resolve(directory);
	const location = (path: string) => resolve(root, path);
	const store: Store = {
		async put(path, data) {
			const file = location(path);
			await mkdir(dirname(file), { recursive: true, mode: 0o700 });
			const temporary = file + "." + crypto.randomUUID();
			await writeFile(temporary, data, { mode: 0o600 });
			await rename(temporary, file);
		},
		async has(path) {
			try {
				await stat(location(path));
				return true;
			} catch (error) {
				if (error instanceof Error && "code" in error && error.code === "ENOENT") {
					return false;
				}
				throw error;
			}
		},
		async read(path) {
			try {
				return await readFile(location(path));
			} catch (error) {
				if (error instanceof Error && "code" in error && error.code === "ENOENT") {
					throw new Error("Unknown Sardine ID", { cause: error });
				}
				throw error;
			}
		},
	};
	const status = localStatusStore(store);
	const images = (input: PhotoRequest) => loadPhotos(input, (id) => store.read(photoPath(id)));
	return {
		cloud: false,
		store,
		location,
		async image(input) {
			const { movie, frame, other } = input;
			const photos = await images(input);
			return frame === undefined ? storyboard(movie, other, photos) : preview(movie, frame, photos);
		},
		async chunk(input) {
			return encodeChunk({ ...input, photos: await images(input) });
		},
		async assemble(movie, keys) {
			async function* chunks() {
				for (const key of keys) {
					yield await store.read(key);
				}
			}
			const pcm = movie.voice ? readVoice(await store.read(voicePath(movie.voice))) : undefined;
			return assemble(movie, chunks(), pcm);
		},
		status: async (id) => publicStatus(await status.load(id)),
		async submit(job) {
			await status.save(job);
			if (job.state === "queued") {
				const worker = spawn(
					process.execPath,
					[fileURLToPath(new URL("./run-local.ts", import.meta.url)), job.jobId],
					{
						detached: true,
						stdio: "ignore",
						env: { ...process.env, SARDINE_HOME: root },
					},
				);
				await once(worker, "spawn");
				worker.unref();
			}
			return job;
		},
	};
}
