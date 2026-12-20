import { fileURLToPath } from "node:url";

// Load only the pinned faces. Host font substitutions can change line breaks.
async function loadCanvas() {
	const previous = process.env.DISABLE_SYSTEM_FONTS_LOAD;
	process.env.DISABLE_SYSTEM_FONTS_LOAD = "1";
	try {
		return await import("@napi-rs/canvas");
	} finally {
		if (previous === undefined) {
			delete process.env.DISABLE_SYSTEM_FONTS_LOAD;
		} else {
			process.env.DISABLE_SYSTEM_FONTS_LOAD = previous;
		}
	}
}
const { createCanvas, GlobalFonts, loadImage, Path2D } = await loadCanvas();
for (const face of ["DejaVuSans", "DejaVuSans-Bold", "DejaVuSansMono", "DejaVuSansMono-Bold"]) {
	const path = fileURLToPath(import.meta.resolve("dejavu-fonts-ttf/ttf/" + face + ".ttf"));
	if (!GlobalFonts.registerFromPath(path)) {
		throw new Error("Missing font " + face);
	}
}
for (const weight of [600, 800]) {
	const file =
		"@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-" + weight + "-normal.woff2";
	if (!GlobalFonts.registerFromPath(fileURLToPath(import.meta.resolve(file)), "Jakarta" + weight)) {
		throw new Error("Missing display font " + weight);
	}
}
for (const style of ["normal", "italic"]) {
	const file = "@fontsource/dm-serif-display/files/dm-serif-display-latin-400-" + style + ".woff2";
	if (!GlobalFonts.registerFromPath(fileURLToPath(import.meta.resolve(file)), "Display" + style)) {
		throw new Error("Missing serif font " + style);
	}
}
const pixelFile = "@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2";
if (!GlobalFonts.registerFromPath(fileURLToPath(import.meta.resolve(pixelFile)), "Pixel")) {
	throw new Error("Missing pixel font");
}
export { createCanvas, loadImage, Path2D };
