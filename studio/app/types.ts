import type { Project } from "@lab/domain/contracts";
export type { Project, EditPlan } from "@lab/domain/contracts";

export interface Photo {
	name: string;
	bitmap: ImageBitmap;
}
export interface Snapshot {
	project: Project;
	files: Array<File>;
}
export type Progress = (message: string) => void;

export type { LibraryItem, ShareLink } from "./utils/library-responses";
