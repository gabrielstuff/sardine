export interface Account {
	owner: string;
	login: string;
	email: string;
}

export function isAccount(value: unknown): value is Account {
	if (!value || typeof value !== "object") {
		return false;
	}
	return (
		"owner" in value &&
		typeof value.owner === "string" &&
		Boolean(value.owner) &&
		"login" in value &&
		typeof value.login === "string" &&
		Boolean(value.login) &&
		"email" in value &&
		typeof value.email === "string" &&
		Boolean(value.email)
	);
}
