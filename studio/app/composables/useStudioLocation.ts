import { useRequestURL, useRuntimeConfig } from "#app";

export function useStudioLocation() {
	const { origin, searchParams } = useRequestURL();
	const { source, libraryOrigin, accountOrigin } = useRuntimeConfig().public;
	// A portable ZIP on another origin stays independent.
	const accessEnabled = libraryOrigin === origin;
	const accountsEnabled = accountOrigin === origin;
	return { origin, source, query: searchParams, accessEnabled, accountsEnabled };
}
