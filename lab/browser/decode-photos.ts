import { studio } from "../domain/studio.ts";
async function decodePhoto(file: File) {
	if (
		!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) ||
		file.size > studio.maxPhotoBytes
	) {
		throw new Error(
			"Select JPEG, PNG, WebP or AVIF photos under " + studio.maxPhotoBytes / 1e6 + " MB.",
		);
	}
	const source = await createImageBitmap(file);
	const scale = Math.min(1, studio.maxPhotoEdge / Math.max(source.width, source.height));
	if (scale === 1) {
		return source;
	}
	try {
		return await createImageBitmap(source, {
			resizeWidth: Math.max(1, Math.round(source.width * scale)),
			resizeHeight: Math.max(1, Math.round(source.height * scale)),
			resizeQuality: "high",
		});
	} finally {
		source.close();
	}
}

export async function decodePhotos(
	files: Array<File>,
	onPhoto: (index: number, total: number) => void,
) {
	const added = [];
	try {
		for (const file of files) {
			onPhoto(added.length + 1, files.length);
			added.push({ name: file.name, bitmap: await decodePhoto(file) });
		}
		return added;
	} catch (error) {
		for (const { bitmap } of added) {
			bitmap.close();
		}
		throw error;
	}
}
