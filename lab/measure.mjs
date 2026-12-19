import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { films, frames } from "./films.mjs";

const origin = new URL(process.env.SARDINE_BENCH_URL);
if (origin.protocol !== "https:" || !process.env.TOKEN) {
	throw new Error("Provide an HTTPS SARDINE_BENCH_URL and TOKEN");
}
const runtime = process.env.SARDINE_SIZE ?? "standard-2";
assert.ok(runtime === "standard-2" || runtime === "standard-4");
const headers = { Authorization: "Bearer " + process.env.TOKEN, "x-instance": runtime };
const output = runtime === "standard-4" ? "out/cloud4" : "out/cloud";
await mkdir(output, { recursive: true });
const subset = process.argv.slice(2);
const picks = subset.length ? subset.map((id) => films.find((f) => f.id === id)) : films;
assert.ok(picks.length > 0 && picks.every(Boolean) && new Set(picks).size === picks.length);
const denied = await fetch(new URL("/metro", origin), { method: "POST", redirect: "error" });
assert.equal(denied.status, 401);
const unknown = await fetch(new URL("/unknown", origin), {
	method: "POST",
	redirect: "error",
	headers,
});
assert.equal(unknown.status, 404);
async function measure(film) {
	const startedAt = new Date().toISOString();
	const started = performance.now();
	const result = await fetch(new URL("/" + film.id, origin), {
		method: "POST",
		headers,
		redirect: "error",
		signal: AbortSignal.timeout(190_000),
	});
	if (!result.ok) {
		throw new Error(
			film.id + " status " + result.status + " " + (await result.text()).slice(0, 180),
		);
	}
	const data = new Uint8Array(await result.arrayBuffer());
	const stats = JSON.parse(result.headers.get("x-sardine"));
	assert.equal(result.headers.get("x-instance"), runtime);
	const sample = result.headers.get("x-sample");
	assert.ok(sample, "Missing sample ID. Verify the deployment version.");
	assert.equal(stats.film, film.id);
	assert.equal(stats.bytes, data.length);
	assert.equal(stats.frames, frames);
	const readyMs = Number(result.headers.get("x-start-ms")),
		boxMs = Number(result.headers.get("x-box-ms"));
	assert.ok(boxMs > 0 && readyMs >= 0);
	const report = {
		...stats,
		startedAt,
		sample,
		shutdown: result.headers.get("x-shutdown"),
		readyMs,
		boxMs,
		downloadedMs: Math.round(performance.now() - started),
		runtime,
	};
	await writeFile(output + "/" + film.id + ".mp4", data);
	await writeFile(output + "/" + film.id + ".json", JSON.stringify(report, null, 2) + "\n");
	process.stdout.write(JSON.stringify(report) + "\n");
}
for (let i = 0; i < picks.length; i += 3) {
	const results = await Promise.allSettled(picks.slice(i, i + 3).map(measure));
	for (const item of results) {
		if (item.status === "rejected") {
			throw item.reason;
		}
	}
}
