import { z } from "zod";
const binding = z.looseObject({
	type: z.string(),
	id: z.string().optional(),
	value: z.unknown().optional(),
});
export const workerConfig = z.looseObject({
	name: z.string(),
	env: z.record(z.string(), binding).optional(),
	manifest: z.looseObject({ mainModule: z.string() }).optional(),
	exports: z.record(z.string(), z.looseObject({ storage: z.string().optional() })).optional(),
});
export const workerRoutes = z.array(
	z.object({
		name: z.string(),
		subdomain: z.object({ enabled: z.boolean(), url: z.string().nullish() }).nullish(),
	}),
);
