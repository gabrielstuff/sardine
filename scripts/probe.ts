import { execFileSync } from "node:child_process";
import { z } from "zod";

const stream = z.object({
	codec_name: z.string(),
	codec_type: z.string(),
	duration: z.string(),
	start_time: z.string(),
	nb_frames: z.string(),
	avg_frame_rate: z.string(),
	width: z.number().optional(),
	height: z.number().optional(),
	sample_rate: z.string().optional(),
});
const metadata = z.object({
	streams: z.array(stream).min(1),
	format: z.object({ size: z.string() }),
});
export function probeMovie(path: string) {
	const output = execFileSync(
		"ffprobe",
		["-v", "error", "-show_streams", "-show_format", "-of", "json", path],
		{ encoding: "utf8" },
	);
	return metadata.parse(JSON.parse(output));
}
