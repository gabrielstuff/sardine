import { z } from "zod";
import { assetId } from "./composition.ts";
import type { Estimate } from "./cost.ts";

const amount = z.number().nonnegative();
export const quoteSchema = z.object({
	frames: amount,
	seconds: amount,
	segments: amount,
	missing: amount,
	reused: amount,
	renderedFrames: amount,
	projectedComputeUsd: amount,
	rateCeilingUsdPerSecond: amount,
	maxParallel: amount,
	instance: z.string(),
	prices: z.object({ cpu: amount, memory: amount, disk: amount }),
	cached: z.boolean(),
}) satisfies z.ZodType<Estimate & { cached: boolean }>;
export const jobSchema = z.object({
	id: assetId,
	jobId: assetId,
	state: z.enum(["queued", "rendering", "assembling", "failed", "complete"]),
	startedAt: amount,
	quote: quoteSchema,
	completed: amount,
	parallelism: amount,
	tasks: z.array(
		z.object({
			key: assetId,
			shot: z.string(),
			lane: amount,
			startedAt: amount,
			elapsedMs: amount,
			from: amount,
			count: amount,
		}),
	),
	budget: z.object({ maxUsd: amount, seconds: amount, reservedUsd: amount }).optional(),
	file: z.string().optional(),
	finishedAt: amount.optional(),
	assemblyMs: amount.optional(),
	bytes: amount.optional(),
	error: z.string().optional(),
});
export type Job = z.infer<typeof jobSchema>;
