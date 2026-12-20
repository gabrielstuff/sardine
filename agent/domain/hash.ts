export async function hash(bytes: string | Uint8Array<ArrayBuffer>) {
	const data = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
	const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
	return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}
