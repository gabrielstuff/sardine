// Only validation errors are safe to return to the uploader.
export class InvalidMedia extends Error {
	name = "InvalidMedia";
}
