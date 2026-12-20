import { SnapshotStorage } from "./snapshot-storage.mjs";
import { fileKey } from "./domain/library.mjs";
import { photoPath } from "./domain/photos.mjs";
import { finalPath } from "./jobs.mjs";

export class LibraryItem extends SnapshotStorage {
	// Copy only an operator-selected album. Library retention is independent of
	// the agent's render cache, even when two snapshots use identical photos.
	async publish(id, data, movieId, ids) {
		const entry = await this.begin(id, data);
		const bucket = this.env.MEDIA;
		for (const [index, photo] of ids.entries()) {
			const source = await bucket.get(photoPath(photo));
			if (!source) {
				throw Error("Missing agent photo.");
			}
			await bucket.put(fileKey(id, String(index)), source.body);
		}
		const output = await bucket.get(await finalPath(movieId));
		if (!output) {
			throw Error("Render this movie before saving it.");
		}
		await bucket.put(fileKey(id, "video"), output.body);
		return this.commit(entry);
	}
}
