import settings from "../../sardine.config.json" with { type: "json" };

export const { prices } = settings.cloudflare;

// GraphQL reports byte-seconds. Memory uses binary GiB and disk uses decimal GB.
export function containerCost(
	{
		cpuTimeSec,
		allocatedMemory,
		allocatedDisk,
	}: { cpuTimeSec: number; allocatedMemory: number; allocatedDisk: number },
	rates = prices,
) {
	const gibSeconds = allocatedMemory / 2 ** 30;
	const gbSeconds = allocatedDisk / 1e9;
	const grossUsd = cpuTimeSec * rates.cpu + gibSeconds * rates.memory + gbSeconds * rates.disk;
	return { gibSeconds, gbSeconds, grossUsd };
}
