import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { films } from "./films.ts";
import { renderFilm } from "./ffmpeg.ts";
if (process.argv[2] === "--listen") {
	let busy = false;
	async function handle(req: IncomingMessage, res: ServerResponse) {
		if (req.url === "/ready") {
			res.end("ok");
			return;
		}
		const film = films.find((f) => req.url === "/" + f.id);
		if (!film || req.method !== "POST") {
			res.writeHead(404).end();
			return;
		}
		if (busy) {
			res.writeHead(409).end();
			return;
		}
		busy = true;
		try {
			const { stats, data } = await renderFilm(film);
			res
				.writeHead(200, {
					"content-type": "video/mp4",
					"content-length": data.length,
					"x-sardine": JSON.stringify(stats),
				})
				.end(data);
		} catch (error) {
			process.stderr.write(String(error) + "\n");
			res.writeHead(500).end("Encoding failed");
		} finally {
			busy = false;
		}
	}
	const server = createServer((req, res) => {
		handle(req, res).catch(() => res.destroy());
	}).listen(8080, "0.0.0.0");
	process.once("SIGTERM", () => {
		server.close();
	});
} else {
	await mkdir("out/native", { recursive: true });
	const picks = films.filter((f) => !process.argv[2] || process.argv[2] === f.id);
	if (!picks.length) {
		throw new Error("Unknown film");
	}
	for (const film of picks) {
		const { data, stats } = await renderFilm(film);
		await writeFile("out/native/" + film.id + ".mp4", data);
		await writeFile("out/native/" + film.id + ".json", JSON.stringify(stats));
		process.stdout.write(JSON.stringify(stats) + "\n");
	}
}
