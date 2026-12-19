// Run with npm run factory. Keep the two common shots and soundtrack shared.
import { mkdir, writeFile } from "node:fs/promises";
import { download, importFile, submit } from "../scripts/client.mjs";
import { score } from "./score.mjs";

await mkdir("out", { recursive: true });
await writeFile("out/score.wav", score());
const { id: audio } = await importFile("audio", "out/score.wav");
const opening = { title: "Sea routes", label: "SARDINE   /   PORT SERIES", frames: 90, motion: 90 };
const closing = {
	title: "All aboard.",
	label: "SARDINE   /   PORT SERIES",
	palette: "paper",
	frames: 90,
	motion: 90,
};
const destinations = [
	["Lisbon", "PT   /   38°43′ N"],
	["Marseille", "FR   /   43°18′ N"],
	["Naples", "IT   /   40°51′ N"],
];
for (const [city, label] of destinations) {
	const stop = { title: city, label, palette: "coral", frames: 90, motion: 90 };
	const movie = await submit({ shots: [opening, stop, closing], audio });
	// Omit the download to keep a virtual movie until someone asks for it.
	const file = "out/" + city + ".mp4";
	await download(movie, file);
	process.stdout.write(
		`${file} encoded ${movie.rendered} new ${movie.rendered === 1 ? "shot" : "shots"}.\n`,
	);
}
