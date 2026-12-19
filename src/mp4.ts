import settings from "../sardine.config.json" with { type: "json" };
import { linkMovie } from "./domain/link-movie.ts";

export { InvalidMovie, unpack } from "./domain/link-movie.ts";
export type { Asset, Shot, Part } from "./domain/link-movie.ts";

const { audioSampleRate: rate, framesPerSecond } = settings.media;
const { maxShots, maxMovieSeconds } = settings.landscape;
export const ticks = rate / framesPerSecond;
if (!Number.isSafeInteger(ticks) || ticks < 1) {
	throw new Error("The audio sample rate must divide evenly by the frame rate");
}
export const movieFormat = { ticks, rate, maxShots, maxMovieSeconds };
export const link = linkMovie.bind(null, movieFormat);
