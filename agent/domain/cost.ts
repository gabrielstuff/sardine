import settings from "../../sardine.config.json" with { type: "json" };
import { limits, weight } from "./composition.ts";
import type { Movie, Plan } from "./composition.ts";
import { containerCost } from "../../lab/domain/container-cost.ts";
function instance(name: string): name is keyof typeof limits.instanceResources {
	return Object.hasOwn(limits.instanceResources, name);
}
function selectInstance(name: string) {
	if (!instance(name)) {
		throw new Error("Unsupported render instance");
	}
	return name;
}
export const renderInstance = selectInstance(limits.instance);
const { vCpu, memoryGiB, diskGB } = limits.instanceResources[renderInstance];
export const maxRate = containerCost({
	cpuTimeSec: vCpu,
	allocatedMemory: memoryGiB * 2 ** 30,
	allocatedDisk: diskGB * 1e9,
}).grossUsd;
export function estimate(movie: Movie, plan: Plan, cloud: boolean) {
	const pixels = (movie.width * movie.height) / (1080 * 1920);
	const renderedFrames = plan.missing.reduce((sum, part) => sum + part.count, 0);
	const units = plan.missing.reduce((sum, part) => sum + weight(part), 0);
	const seconds = plan.frames / movie.fps;
	const estimatedSeconds =
		(units / 360) * (1 + 4 * pixels) + plan.missing.length * 1.2 + 1.5 + seconds * 0.06;
	return {
		frames: plan.frames,
		seconds,
		segments: plan.parts.length,
		missing: plan.missing.length,
		reused: plan.reused,
		renderedFrames,
		projectedComputeUsd: cloud ? Number((maxRate * estimatedSeconds).toFixed(7)) : 0,
		rateCeilingUsdPerSecond: cloud ? maxRate : 0,
		maxParallel: cloud ? limits.maxParallel : limits.localMaxParallel,
		instance: cloud ? limits.instance : "local",
		prices: settings.cloudflare.prices,
	};
}
// Reserve the maximum CPU, provisioned RAM and disk for a bounded dispatch.
// Storage, network, startup variance and the subscription remain separate.
export type Estimate = ReturnType<typeof estimate>;
export function dispatchBudget(
	estimate: Pick<Estimate, "projectedComputeUsd" | "missing">,
	maxUsd?: number,
) {
	if (maxUsd === undefined || !Number.isFinite(maxUsd) || maxUsd <= 0 || maxUsd > limits.maxUsd) {
		throw new Error("Supply maxUsd between 0 and " + limits.maxUsd + " for cloud compute");
	}
	if (estimate.projectedComputeUsd > maxUsd) {
		throw new Error("Projected Container compute exceeds maxUsd");
	}
	const calls = estimate.missing + 1;
	const seconds = Math.min(limits.timeoutSeconds, Math.floor(maxUsd / maxRate / calls) - 2);
	if (seconds < 4) {
		throw new Error("Budget too small for startup and shutdown");
	}
	return { maxUsd, seconds, reservedUsd: (seconds + 2) * calls * maxRate };
}
