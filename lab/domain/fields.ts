import type { Project, Snapshot, EditPlan } from "./contracts.ts";
type JsonValue = null | boolean | number | string | Array<JsonValue> | { [key: string]: JsonValue };
type InputFields = { [K in keyof Project | keyof Snapshot | keyof EditPlan | "days"]?: JsonValue };
export function strings(value: unknown): value is Array<string> {
	return Array.isArray(value) && value.every((v) => typeof v === "string");
}
export function numbers(value: unknown): value is Array<number> {
	return Array.isArray(value) && value.every(finite);
}
// Read untrusted JSON without assigning a shape before validation.
export function fields(value: unknown): InputFields {
	return isRecord(value) ? value : {};
}
function isRecord(value: unknown): value is InputFields {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function finite(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}
