import { SnapshotStorage } from "./snapshot-storage.ts";
import { fileKey, snapshot } from "./domain/library.ts";
import { photoPath } from "./domain/photos.ts";
import { finalPath } from "./jobs.ts";

export class LibraryItem extends SnapshotStorage {
	// Copy only an operator-selected album. Library retention is independent of
	// the agent's render cache, even when two snapshots use identical photos.
	async publish(id: string, data: unknown, movieId: string, ids: Array<string>) {
		const entry = await this.begin(snapshot(id, data));
		const bucket = this.env.MEDIA;
		for (const [index, photo] of ids.entries()) {
			const source = await bucket.get(photoPath(photo));
			if (!source) {
				throw new Error("Missing agent photo.");
			}
			await bucket.put(fileKey(id, String(index)), source.body);
		}
		const output = await bucket.get(await finalPath(movieId));
		if (!output) {
			throw new Error("Render this movie before saving it.");
		}
		await bucket.put(fileKey(id, "video"), output.body);
		return this.commit(entry);
	}
}
