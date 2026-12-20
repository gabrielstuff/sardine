import type { Canvas, Image, SKRSContext2D } from "@napi-rs/canvas";

export type Pen = CanvasRenderingContext2D | SKRSContext2D;
export type Surface = HTMLCanvasElement | Canvas;
export type Picture = ImageBitmap | Image | Surface;
export type CanvasFactory = (width: number, height: number) => Surface;
export type Point = [number, number];

export function context2D(canvas: Surface, read = false) {
	const context = canvas.getContext("2d", { willReadFrequently: read });
	if (!context) {
		throw new Error("Cannot open a 2D canvas.");
	}
	return context;
}

export function paintImage(
	pen: Pen,
	image: Picture,
	...area:
		| [number, number, number, number]
		| [number, number, number, number, number, number, number, number]
) {
	if ("drawCanvas" in pen) {
		if (!("encodeSync" in image || "src" in image)) {
			throw new Error("Expected a native image.");
		}
		if (area.length === 4) {
			pen.drawImage(image, ...area);
		} else {
			pen.drawImage(image, ...area);
		}
	} else {
		if ("encodeSync" in image || "src" in image) {
			throw new Error("Expected a browser image.");
		}
		if (area.length === 4) {
			pen.drawImage(image, ...area);
		} else {
			pen.drawImage(image, ...area);
		}
	}
}
