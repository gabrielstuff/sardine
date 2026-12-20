import { initLogger, log } from "evlog";

initLogger({ env: { service: "sardine" }, pretty: false });

type Operation = "render" | "access" | "session" | "library" | "agent" | "google";

// Never pass requests, URLs, credentials or provider error messages to evlog.
export function reportFailure(operation: Operation, status: number, cause?: unknown) {
	const kind =
		cause instanceof TypeError ? "type" : cause instanceof SyntaxError ? "syntax" : "failure";
	log.error({ operation, status, kind });
}

export function unavailable(operation: Operation, cause: unknown) {
	reportFailure(operation, 503, cause);
	return new Response("Service unavailable. Please retry.", {
		status: 503,
		headers: { "cache-control": "private, no-store" },
	});
}
