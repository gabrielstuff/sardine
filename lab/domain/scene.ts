import type { Pen } from "./surface.ts";
export type Note = (
	at: number,
	midi: number,
	level: number,
	length: number,
	fall: number,
	drum?: boolean,
) => void;
export interface Scene {
	episode: string;
	title: string;
	style: string;
	acceleratedCanvasMinWidth?: number;
	draw: (context: Pen, time: number, section: number) => void;
	music: (play: Note, section: number) => void;
}
export type Film = Scene & { id: string };
