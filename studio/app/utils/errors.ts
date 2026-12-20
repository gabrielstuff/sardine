export function errorMessage(cause: unknown) {
	return cause instanceof Error && cause.message
		? cause.message
		: "Something went wrong. Please retry.";
}
