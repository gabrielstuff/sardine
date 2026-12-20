import type { Movie, PlannedChunk } from "./domain/composition.ts";
import type { Job } from "./domain/job.ts";
export type { Job };

export type Bytes = Uint8Array<ArrayBuffer>;
export interface Store {
	put(key: string, value: string | Bytes): Promise<void>;
	has(key: string): Promise<boolean>;
	read(key: string): Promise<Bytes>;
}
export type Submission = { id: string; parallelism?: number; maxUsd?: number };
export interface ImageRequest {
	movie: Movie;
	frame?: number;
	other?: Movie;
}
export type ChunkRequest = Pick<Movie, "width" | "height" | "fps"> & { part: PlannedChunk };
export interface ImageResult {
	data: string;
	mimeType: string;
}
export interface SaveAlbum {
	id: string;
	name: string;
	days: number;
}
export interface Backend {
	cloud: boolean;
	store: Store;
	library?: {
		list(cursor?: string): Promise<object>;
		import(id: string): Promise<object>;
		save(album: SaveAlbum): Promise<object>;
	};
	location(path: string): string;
	image(input: ImageRequest, maxUsd?: number): Promise<ImageResult>;
	chunk(input: ChunkRequest, lane: number, job: Job): Promise<Bytes>;
	assemble(movie: Movie, keys: Array<string>, job: Job): Promise<Bytes>;
	submit(job: Job): Promise<Job>;
	status(id: string): Promise<Job>;
}
