import { studio } from "./studio.ts";
import { pixelWasm } from "./pixel-wasm.ts";

export const matrix = studio.sampleMatrix;

interface PixelExports {
	memory: WebAssembly.Memory;
	reserve: (length: number) => number;
	initialize: () => number;
	apply: (width: number, grain: number) => void;
}
function isPixelModule(value: WebAssembly.Exports): value is WebAssembly.Exports & PixelExports {
	return (
		typeof value.memory === "object" &&
		"buffer" in value.memory &&
		typeof value.reserve === "function" &&
		typeof value.initialize === "function" &&
		typeof value.apply === "function"
	);
}
function createKernel() {
	const bytes = Uint8Array.from(atob(pixelWasm), (character) => character.charCodeAt(0));
	const module = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
	if (!isPixelModule(module)) {
		throw new Error("Invalid Sardine pixel module.");
	}
	const { memory, reserve, initialize, apply }: PixelExports = module;
	const palette = studio.colors.map((hex) => Number.parseInt(hex.slice(1), 16));
	if (matrix.length !== 16 || !palette.length) {
		throw new Error("Check the pixel matrix and palette.");
	}
	const length = matrix.length + palette.length;
	const start: number = reserve(length);
	const input = new Uint32Array(memory.buffer, start, length);
	input.set(matrix);
	input.set(palette, matrix.length);
	const table: number = initialize();
	// A copy keeps the GPU texture source valid when Wasm memory grows.
	const lookup = new Uint8Array(memory.buffer, table, 512 * 512 * 4).slice();
	return { memory, reserve, apply, lookup };
}

let kernel: ReturnType<typeof createKernel> | undefined;
export function pixelTable() {
	kernel ??= createKernel();
	return kernel;
}

export function gradeCPU(
	bytes: Uint8ClampedArray | Uint8Array,
	write: Uint32Array,
	width: number,
	height: number,
	grain = true,
) {
	const count = width * height;
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		bytes.length !== 4 * count ||
		write.length !== count
	) {
		throw new Error("Pixel buffers must match the frame dimensions.");
	}
	const { memory, reserve, apply } = pixelTable();
	const offset: number = reserve(count);
	new Uint8Array(memory.buffer, offset, bytes.length).set(bytes);
	apply(width, Number(grain));
	write.set(new Uint32Array(memory.buffer, offset, count));
}
