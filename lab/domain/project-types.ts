export interface EditPlan {
	duration: number;
	aspect: string;
	cuts: Array<number>;
	palette: Array<string>;
	motion: number;
	transition: string;
	look?: string;
}

export interface Project {
	brief: string;
	seconds: number;
	look: string;
	aspect: string;
	uhd: boolean;
	photoCount: number;
	reference: EditPlan | null;
	sound: boolean;
	photos: Array<string>;
	manualSettings?: Pick<Project, "aspect" | "seconds">;
}
