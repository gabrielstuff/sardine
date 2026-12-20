import { z } from "zod";
const amount = z.number().nonnegative();
export const renderStats = z.looseObject({
	film: z.string(),
	bytes: amount,
	frames: amount,
	fps: amount,
	width: amount,
	height: amount,
	elapsedMs: amount,
	runtime: z.string().optional(),
	startedAt: z.string().optional(),
	sample: z.string().optional(),
	shutdown: z.string().nullish(),
	cloudRenderUsd: amount.optional(),
	readyMs: amount.optional(),
	boxMs: amount.optional(),
	downloadedMs: amount.optional(),
});
export const cloudStats = renderStats.extend({
	startedAt: z.string(),
	downloadedMs: amount,
	nodeCpuSec: amount,
	ffmpegCpuSec: amount,
	cgroupCpuSec: amount.nullish(),
});
const counters = z.object({
	cpuTimeSec: amount,
	allocatedMemory: amount,
	allocatedDisk: amount,
	txBytes: amount,
});
export const usageReport = z.object({
	prices: z.object({ cpu: amount, memory: amount, disk: amount }),
	costs: z.array(counters.extend({ film: z.string(), sample: z.string(), grossUsd: amount })),
});
const usage = z.object({
	dimensions: z.object({
		film: z.string().nullable(),
		tier: z.string().nullable(),
		sample: z.string().nullable(),
	}),
	sum: counters,
});
export const analytics = z.object({
	errors: z.array(z.object({ message: z.string() })).nullish(),
	data: z
		.object({
			viewer: z.object({
				accounts: z.array(z.object({ containersUsageAdaptiveGroups: z.array(usage) })).min(1),
			}),
		})
		.nullish(),
});
