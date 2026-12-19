import { draftFilm, studio } from "../lab/domain/studio.mjs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
	assetId,
	blocksRender,
	compose,
	frameCount,
	inspect,
	limits,
	recipeSchema,
	shotChanges,
	shotId,
	timeline,
} from "./domain/composition.mjs";
import { sceneIds } from "../lab/domain/render-settings.mjs";
import { saveMovie, getMovie, startJob, quoteJob } from "./jobs.mjs";

const budget = z
	.number()
	.positive()
	.max(limits.maxUsd)
	.optional()
	.describe(
		"USD dispatch allowance. Required for uncached cloud compute. Excludes storage, transfer and subscription.",
	);
const project = { id: assetId.describe("Immutable composition ID on this server.") };
function changes(before, after) {
	const changed = [];
	const ids = new Set([...before.shots, ...after.shots].map((shot) => shot.id));
	for (const id of ids) {
		const previous = before.shots.findIndex((shot) => shot.id === id);
		const next = after.shots.findIndex((shot) => shot.id === id);
		if (
			previous !== next ||
			JSON.stringify(before.shots[previous]) !== JSON.stringify(after.shots[next])
		) {
			changed.push(id);
		}
	}
	const fields = Object.keys(recipeSchema.shape).filter(
		(key) => key !== "shots" && before[key] !== after[key],
	);
	return { changed, fields };
}
function content(result) {
	const { data, mimeType, ...report } = result;
	const blocks = [{ type: "text", text: JSON.stringify(report) }];
	if (data) {
		blocks.push({ type: "image", mimeType, data });
	}
	return { content: blocks };
}

export function createServer(backend) {
	const server = new McpServer({ name: "sardine", version: "1.0.0" });
	const { store } = backend;
	function tool(name, description, schema, action) {
		server.registerTool(
			"sardine_" + name,
			{ description, inputSchema: z.strictObject(schema) },
			async (args) => {
				try {
					return content(await action(args));
				} catch (error) {
					return { isError: true, content: [{ type: "text", text: error.message.slice(0, 1200) }] };
				}
			},
		);
	}
	const imageCost = backend.cloud ? " May start one paid Container. Supply maxUsd." : "";
	tool("catalog", "List scene IDs, settings and execution target.", {}, () => ({
		sceneIds,
		formats: studio.formats,
		limits,
		backend: backend.cloud ? "cloud" : "local",
	}));
	tool(
		"draft",
		"Turn a brief into an editable Studio recipe. Give one short sentence per scene. To reproduce a reference, supply its observed timing and palette. No network access or rendering.",
		{
			brief: z.string().trim().min(1).max(studio.maxBriefLength),
			look: z.enum(studio.looks).optional(),
			aspect: z.enum(Object.keys(studio.formats)).optional(),
			uhd: z.boolean().optional(),
			seconds: z.number().min(1).max(studio.maxSeconds).optional(),
			reference: z
				.strictObject({
					duration: z.number().min(1).max(studio.maxSeconds),
					cuts: z.array(z.number().positive()).max(limits.maxShots - 1),
					palette: z
						.array(z.string().regex(/^#[0-9a-f]{6}$/iu))
						.length(3)
						.describe("Dark background, light text, accent"),
					transition: z.enum(["cut", "slide", "fade"]),
					motion: z.number().min(0).max(1),
					aspect: z.enum(Object.keys(studio.formats)).optional(),
					look: z.enum(studio.looks).optional(),
				})
				.optional(),
		},
		(input) => ({
			recipe: compose(draftFilm({ ...input, aspect: input.aspect ?? input.reference?.aspect })),
		}),
	);
	tool(
		"create",
		"Store an immutable composition. Use seconds per shot. Returns its id.",
		{ recipe: recipeSchema },
		({ recipe }) => saveMovie(store, recipe),
	);
	tool(
		"get",
		"Read an immutable composition for export or a new cut.",
		project,
		async ({ id }) => ({ id, recipe: await getMovie(store, id) }),
	);
	tool(
		"edit",
		"Patch one shot by ID. Replace layers as a list. Returns a new composition ID.",
		{ ...project, shotId, changes: shotChanges },
		async ({ id, shotId, changes }) => {
			const movie = await getMovie(store, id);
			const shot = movie.shots.find((item) => item.id === shotId);
			if (!shot) {
				throw new Error("Unknown shot ID");
			}
			if (!Object.keys(changes).length) {
				throw new Error("Specify a change");
			}
			Object.assign(shot, changes);
			return saveMovie(store, movie);
		},
	);
	tool(
		"validate",
		"Check a proposed recipe without storing it. Returns issues and frame boundaries.",
		{ recipe: recipeSchema },
		({ recipe }) => {
			const movie = compose(recipe);
			const { issues } = inspect(movie);
			return {
				valid: !issues.some(blocksRender),
				issues,
				frames: frameCount(movie),
				shots: timeline(movie).map(({ shot, start, end }) => ({ id: shot.id, start, end })),
			};
		},
	);
	tool(
		"preview",
		"Inspect one zero-based frame." + imageCost,
		{ ...project, frame: z.number().int().nonnegative(), maxUsd: budget },
		async ({ id, frame, maxUsd }) => {
			const movie = await getMovie(store, id);
			if (frame >= frameCount(movie)) {
				throw new Error("Frame outside timeline");
			}
			return backend.image({ movie, frame }, maxUsd);
		},
	);
	tool(
		"storyboard",
		"See three sample frames per shot in timeline order." + imageCost,
		{ ...project, maxUsd: budget },
		async ({ id, maxUsd }) => backend.image({ movie: await getMovie(store, id) }, maxUsd),
	);
	tool(
		"review",
		"Check pixels, motion, contrast and bounds. Repair fixes contrast and offscreen layers in a copy." +
			imageCost,
		{ ...project, repair: z.boolean().optional(), maxUsd: budget },
		async ({ id, repair, maxUsd }) => {
			const original = await getMovie(store, id);
			const { issues, movie } = inspect(original, repair);
			const result = await backend.image({ movie }, maxUsd);
			const fixed = issues.filter((issue) => issue.fixed);
			const revision = fixed.length ? await saveMovie(store, movie) : { id };
			return { ...result, ...revision, fixed };
		},
	);
	tool(
		"compare",
		"Compare versions by shot ID. A is left and B is right." + imageCost,
		{ before: assetId, after: assetId, maxUsd: budget },
		async ({ before, after, maxUsd }) => {
			const movie = await getMovie(store, before),
				other = await getMovie(store, after);
			return { ...(await backend.image({ movie, other }, maxUsd)), ...changes(movie, other) };
		},
	);
	tool(
		"estimate",
		"Check cache hits, frames and projected compute in USD. Starts no encoder.",
		project,
		({ id }) => quoteJob(backend, id),
	);
	tool(
		"render",
		"Submit one export. Poll sardine_status. The cloud needs a separate maxUsd per uncached export.",
		{ ...project, maxUsd: budget, parallelism: z.number().int().positive().optional() },
		(args) => startJob(backend, args),
	);
	tool(
		"status",
		"Read job progress and final MP4 location. Cloud downloads require the same bearer token.",
		{ jobId: assetId },
		({ jobId }) => backend.status(jobId),
	);
	return server;
}
