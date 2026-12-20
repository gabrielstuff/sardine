import { jobSchema } from "./domain/job.ts";
import { errorMessage } from "../lab/domain/errors.ts";
import type { Backend, Store, Job, Bytes, Submission } from "./backend.ts";
import {
	plan,
	limits,
	blocksRender,
	hash,
	assetId,
	compose,
	movieId,
	inspect,
	frameCount,
	sampleRate,
} from "./domain/composition.ts";
import { estimate, dispatchBudget } from "./domain/cost.ts";
import { readVoice } from "./domain/voice.ts";
import { photoPath } from "./domain/photos.ts";

const chunkPath = (key: string) => "chunks/" + key + ".h264";
export const voicePath = (key: string) => "voices/" + key + ".wav";
export const moviePath = (key: string) => "movies/" + key + ".json";
const jobPath = (key: string) => "jobs/" + key + ".json";
export const finalPath = async (id: string) =>
	"outputs/" + (await hash(limits.revision + "-" + id)) + ".mp4";
export async function saveVoice(store: Store, wav: Bytes) {
	const pcm = readVoice(wav);
	const voice = await hash(wav);
	await store.put(voicePath(voice), wav);
	return { voice, seconds: pcm.byteLength / (sampleRate * 2) };
}
export async function saveMovie(store: Store, input: unknown) {
	const movie = compose(input);
	for (const id of new Set(movie.photoIds)) {
		if (!(await store.has(photoPath(id)))) {
			throw new Error("Upload every photo to this server before creating the collage.");
		}
	}
	if (movie.voice) {
		const pcm = readVoice(await store.read(voicePath(movie.voice)));
		if (pcm.byteLength > (frameCount(movie) * sampleRate * 2) / movie.fps) {
			throw new Error("Narration exceeds composition duration");
		}
	}
	const id = await movieId(movie);
	await store.put(moviePath(id), JSON.stringify(movie));
	return { id, frames: frameCount(movie), seconds: frameCount(movie) / movie.fps };
}
export async function getMovie(store: Store, id: string) {
	return compose(
		JSON.parse(new TextDecoder().decode(await store.read(moviePath(assetId.parse(id))))),
	);
}

async function prepare(backend: Backend, id: string) {
	const movie = await getMovie(backend.store, id);
	const output = await finalPath(id);
	const cached = await backend.store.has(output);
	const work = await plan(movie, (key) => cached || backend.store.has(chunkPath(key)));
	const quote = { ...estimate(movie, work, backend.cloud), cached };
	if (cached) {
		quote.projectedComputeUsd = 0;
	}
	return { movie, output, work, quote };
}
export async function quoteJob(backend: Backend, id: string) {
	return (await prepare(backend, id)).quote;
}
function complete(backend: Backend, job: Job, output: string): Job {
	return { ...job, state: "complete", finishedAt: Date.now(), file: backend.location(output) };
}
export function localStatusStore(store: Store) {
	return {
		load: async (id: string) =>
			jobSchema.parse(
				JSON.parse(new TextDecoder().decode(await store.read(jobPath(assetId.parse(id))))),
			),
		save: (job: Job) => store.put(jobPath(job.jobId), JSON.stringify(job)),
	};
}
export function publicStatus(job: Job): Job {
	if (
		!["failed", "complete"].includes(job.state) &&
		Date.now() - job.startedAt > limits.jobTtlMinutes * 60_000
	) {
		return { ...job, state: "failed", error: "Job expired. Submit again to reuse completed work." };
	}
	return job;
}
export async function startJob(backend: Backend, { id, parallelism, maxUsd }: Submission) {
	const { quote, movie, output } = await prepare(backend, id);
	if (inspect(movie).issues.some(blocksRender)) {
		throw new Error("Run sardine_review with repair before rendering");
	}
	const job: Job = {
		id,
		jobId: await hash(crypto.randomUUID()),
		startedAt: Date.now(),
		state: "queued",
		quote,
		completed: 0,
		parallelism: Math.min(parallelism ?? quote.maxParallel, quote.maxParallel),
		tasks: [],
	};
	if (quote.cached) {
		return backend.submit(complete(backend, job, output));
	}
	if (backend.cloud) {
		job.budget = dispatchBudget(quote, maxUsd);
	}
	return backend.submit(job);
}

// The same scheduling and retry rules apply to both transports. A fresh request
// can pick up successfully stored segments after a failure or disconnection.
export async function runJob(backend: Backend, job: Job, save: (value: Job) => Promise<void>) {
	if (job.state !== "queued") {
		return;
	}
	let writes = Promise.resolve();
	function record() {
		const snapshot = structuredClone(job);
		writes = writes.then(() => save(snapshot));
		return writes;
	}
	try {
		const { movie, output, work, quote } = await prepare(backend, job.id);
		if (quote.cached) {
			await save(complete(backend, job, output));
			return;
		}
		if (backend.cloud) {
			job.budget = dispatchBudget(quote, job.budget?.maxUsd);
		}
		job.quote = quote;
		job.state = "rendering";
		await record();
		const { width, height, fps } = movie;
		const queue = [...work.missing];
		const checkDeadline = () => {
			if (Date.now() - job.startedAt > (limits.jobTtlMinutes * 60 - limits.timeoutSeconds) * 1000) {
				throw new Error("Job deadline reached");
			}
		};
		let failed = false;
		async function renderLane(lane: number) {
			while (!failed && queue.length) {
				checkDeadline();
				const part = queue.shift();
				if (!part) {
					break;
				}
				const startedAt = Date.now();
				try {
					const bytes = await backend.chunk({ width, height, fps, part }, lane, job);
					await backend.store.put(chunkPath(part.key), bytes);
					job.tasks.push({
						key: part.key,
						shot: part.shotId,
						from: part.from,
						count: part.count,
						lane,
						startedAt,
						elapsedMs: Date.now() - startedAt,
					});
					job.completed++;
					await record();
				} catch (error) {
					failed = true;
					throw error;
				}
			}
		}
		const results = await Promise.allSettled(
			Array.from({ length: Math.min(job.parallelism, queue.length) }, (_, lane) =>
				renderLane(lane),
			),
		);
		const rejected = results.find((result) => result.status === "rejected");
		if (rejected) {
			throw rejected.reason;
		}
		checkDeadline();
		job.state = "assembling";
		await record();
		const start = Date.now();
		const keys = work.parts.map((part) => chunkPath(part.key));
		const bytes = await backend.assemble(movie, keys, job);
		if (bytes.byteLength > limits.maxOutputBytes) {
			throw new Error("Output exceeds the byte limit");
		}
		await backend.store.put(output, bytes);
		job.assemblyMs = Date.now() - start;
		job.bytes = bytes.byteLength;
		await save(complete(backend, job, output));
	} catch (error) {
		await save({
			...job,
			state: "failed",
			error: errorMessage(error).slice(0, 400),
			finishedAt: Date.now(),
		});
	}
}
