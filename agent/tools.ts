import { errorMessage } from "../lab/domain/errors.ts";
import type { Movie } from "./domain/composition.ts";
import type { Backend, ImageResult } from "./backend.ts";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { draftFilm, studio } from "../lab/domain/studio.ts";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
	assetId,
	blocksRender,
	compose,
	frameCount,
	inspect,
	limits,
	photoIds,
	visiblePhotoIds,
	recipeSchema,
	shotChanges,
	shotId,
	timeline,
} from "./domain/composition.ts";
import { sceneIds } from "../lab/domain/render-settings.ts";
import { saveMovie, getMovie, startJob, quoteJob } from "./jobs.ts";
import { savePhoto } from "./domain/photos.ts";
import { librarySettings } from "../lab/domain/library.ts";
import { itemPattern } from "./domain/library.ts";

const budget = z
	.number()
	.positive()
	.max(limits.maxUsd)
	.optional()
	.describe(
		"USD dispatch allowance. Required for uncached cloud compute. Excludes storage, transfer and subscription.",
	);
const project = { id: assetId.describe("Immutable composition ID on this server.") };
function changes(before: Movie, after: Movie) {
	const changed = [];
	const ids = new Set([...before.shots, ...after.shots].map((shot) => shot.id));
	for (const id of ids) {
		const previous = before.shots.findIndex((shot) => shot.id === id);
		const next = after.shots.findIndex((shot) => shot.id === id);
		if (
			previous !== next ||
			JSON.stringify(before.shots[previous]) !== JSON.stringify(after.shots[next]) ||
			JSON.stringify(visiblePhotoIds(before, before.shots[previous])) !==
				JSON.stringify(visiblePhotoIds(after, after.shots[next]))
		) {
			changed.push(id);
		}
	}
	const fields = recipeSchema
		.keyof()
		.options.filter(
			(key) => key !== "shots" && JSON.stringify(before[key]) !== JSON.stringify(after[key]),
		);
	return { changed, fields };
}
function content(result: object): CallToolResult {
	const { data, mimeType, ...report } = result as Partial<ImageResult>;
	const blocks: CallToolResult["content"] = [
		{ type: "text", text: JSON.stringify(data ? report : result) },
	];
	if (data && mimeType) {
		blocks.push({ type: "image", mimeType, data });
	}
	return { content: blocks };
}

export function createServer(backend: Backend) {
	const server = new McpServer({ name: "sardine", version: "1.0.0" });
	const { store } = backend;
	function tool<S extends z.ZodRawShape>(
		name: string,
		description: string,
		schema: S,
		action: (input: z.output<z.ZodObject<S>>) => object | Promise<object>,
	) {
		const inputSchema = z.strictObject(schema);
		server.registerTool<never, typeof inputSchema>(
			"sardine_" + name,
			{ description, inputSchema },
			async (args) => {
				try {
					return content(await action(args));
				} catch (error) {
					return {
						isError: true,
						content: [{ type: "text", text: errorMessage(error).slice(0, 1200) }],
					};
				}
			},
		);
	}
	const imageCost = backend.cloud ? " May start one paid Container. Supply maxUsd." : "";
	const { library } = backend;
	if (library) {
		tool(
			"library_list",
			"List private Studio snapshots. Follow cursor for more.",
			{ cursor: z.string().max(2048).optional() },
			({ cursor }) => library.list(cursor),
		);
		tool(
			"library_import",
			"Copy a Studio project and its photos into the separate persistent agent cache. Returns a movie id for preview, review and render.",
			{ snapshotId: z.string().regex(itemPattern) },
			({ snapshotId }) => library.import(snapshotId),
		);
		tool(
			"library_save",
			"Save a completed Studio photo album, editable photos and MP4 in the private library. No public link is created.",
			{
				...project,
				name: z.string().trim().min(1).max(librarySettings.maxNameLength),
				days: z
					.number()
					.int()
					.min(1)
					.max(librarySettings.maxDays)
					.default(librarySettings.defaultDays),
			},
			(args) => library.save(args),
		);
	}
	tool("catalog", "List scene IDs, settings and execution target.", {}, () => ({
		sceneIds,
		formats: studio.formats,
		limits,
		photos: {
			maxCount: studio.maxPhotos,
			maxEdge: studio.maxPhotoEdge,
			maxBytes: librarySettings.maxPhotoBytes,
		},
		backend: backend.cloud ? "cloud" : "local",
	}));
	tool(
		"photo",
		"Import one JPEG, PNG or WebP as raw base64 on this server. Prefer the photo CLI for large files. Returns an immutable ID for draft.photoIds.",
		{
			base64: z
				.string()
				.min(4)
				.max(4 * Math.ceil(librarySettings.maxPhotoBytes / 3)),
		},
		({ base64 }) =>
			savePhoto(
				store,
				Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)),
			),
	);
	tool(
		"draft",
		"Turn a brief or ordered photoIds into a Studio recipe. Give one short sentence per scene. Set look to collage for a photo album. No rendering.",
		{
			brief: z.string().trim().max(studio.maxBriefLength).optional(),
			photoIds: photoIds.optional(),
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
			recipe: compose({
				...draftFilm({
					...input,
					reference: input.reference && {
						...input.reference,
						aspect: input.reference.aspect ?? input.aspect ?? studio.defaultAspect,
					},
					photoCount: input.photoIds?.length,
					aspect: input.aspect ?? input.reference?.aspect,
				}),
				photoIds: input.photoIds,
			}),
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
