import { fileURLToPath } from "node:url";

// Load only the pinned faces. Host font substitutions can change line breaks.
const previous = process.env.DISABLE_SYSTEM_FONTS_LOAD;
process.env.DISABLE_SYSTEM_FONTS_LOAD = "1";
const { createCanvas, GlobalFonts } = await import("@napi-rs/canvas");
if (previous === undefined) {
	delete process.env.DISABLE_SYSTEM_FONTS_LOAD;
} else {
	process.env.DISABLE_SYSTEM_FONTS_LOAD = previous;
}
for (const face of ["DejaVuSans", "DejaVuSans-Bold", "DejaVuSansMono", "DejaVuSansMono-Bold"]) {
	const path = fileURLToPath(import.meta.resolve("dejavu-fonts-ttf/ttf/" + face + ".ttf"));
	if (!GlobalFonts.registerFromPath(path)) {
		throw new Error("Missing font " + face);
	}
}
export { createCanvas };
