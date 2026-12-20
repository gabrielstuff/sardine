import type { Rotary } from "../../domain/rotary.ts";
import type { Canvas } from "@napi-rs/canvas";
import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import {
	circle,
	rect,
	path,
	ease,
	seededRandom as noise,
	tau,
	clamp,
} from "../../../lab/domain/drawing.ts";
import { createCanvas } from "../canvas.ts";
import { chamber, centre, wall, offset, fraction } from "./geometry.ts";
import { ink, gold, cyan, white, metal, ring } from "./housing.ts";

export const stages = [cyan, "#C5ADFF", "#FFAD47", "#B2C7D9"];
const faces = ["#FF668A", "#93FBBB", "#CE98FF"];
const fills = ["#194C74", "#524A96", "#BC4624", "#393E57"];
const teeth = new Map<number, Array<Array<number>>>();
function gear(ctx: Pen, n: number, r: number, angle: number, fill: string | CanvasGradient) {
	let points = teeth.get(n);
	if (!points) {
		points = [];
		for (let i = 0; i < n; i++) {
			for (const [u, d] of [
				[0, -1.7],
				[0.22, -1.7],
				[0.35, 1.8],
				[0.72, 1.8],
				[0.87, -1.7],
			]) {
				const a = ((i + u) * tau) / n;
				points.push([(r + d) * Math.cos(a), (r + d) * Math.sin(a)]);
			}
		}
		teeth.set(n, points);
	}
	ctx.save();
	ctx.rotate(angle);
	path(ctx, points, fill);
	path(ctx, points, ink, 1);
	ctx.restore();
}
function charge(
	ctx: Pen,
	part: ReturnType<typeof chamber>,
	t: number,
	focus: boolean,
	particles: boolean,
) {
	const { stage, phase, outline, inner, outer } = part;
	const tone = stages[stage];
	const burn = stage === 2;
	const fill = burn
		? metal(ctx, 46, 53, 64, ["#FFF78E", "#FF982E", "#E84824", "#8D342E"])
		: fills[stage];
	ctx.save();
	path(ctx, outline, fill);
	ctx.clip();
	if (particles) {
		const packed = (phase * 4) % 1;
		const amount = stage === 0 ? packed : stage === 3 ? 1 - packed : 1;
		for (let i = 0; i < Math.round(54 * amount) + 7; i++) {
			const f = noise(i + 16) * 0.85 + 0.075;
			const u = clamp(f + 0.048 * Math.sin(t * 4 + i * 21) + 0.018 * Math.cos(t * 7 + i * 13));
			const j = Math.round(48 * u);
			const v = 0.5 + 0.43 * Math.sin(t * 1.7 + i * 38 + phase * 6);
			const x = inner[j][0] * (1 - v) + outer[j][0] * v;
			const y = inner[j][1] * (1 - v) + outer[j][1] * v;
			const size = (1.7 + noise(41 + i) * 3.1) * (burn ? 1.32 : 1);
			rect(
				ctx,
				x - size * 0.5 - 0.55,
				y - size * 0.5 - 0.55,
				size + 1.1,
				size + 1.1,
				burn ? "#B0391A" : ink,
			);
			rect(
				ctx,
				x - size * 0.5,
				y - size * 0.5,
				size,
				size,
				i % 4 === 0 ? (burn ? white : "#F7F9FF") : tone,
			);
		}
	}
	if (burn && phase < 0.625) {
		const flame = ctx.createRadialGradient(87, 0, 1, 87, 0, 27 + (phase - 0.5) * 675);
		flame.addColorStop(0, "#FFF9CF");
		flame.addColorStop(0.42, "#FFE25ABD");
		flame.addColorStop(1, "#FF8A2900");
		rect(ctx, -130, -140, 260, 280, flame);
	}
	ctx.restore();
	if (focus) {
		path(ctx, outline, tone, 3.8);
		path(ctx, outer, white, 1.4);
	}
}
function spark(ctx: Pen, t: number, brightness: number) {
	ctx.save();
	ctx.globalAlpha = brightness;
	for (const y of [-14, 14]) {
		const glow = ctx.createRadialGradient(90, y, 0, 90, y, 25);
		glow.addColorStop(0, "#FFFFFF");
		glow.addColorStop(0.35, "#FFE46BD6");
		glow.addColorStop(1, "#FFC23800");
		rect(ctx, 64, y - 26, 52, 52, glow);
		path(
			ctx,
			[
				[93, y],
				[87, y - 1],
				[84, y + Math.sin(57 * t) * 4],
				[80, y],
				[76, y - 3],
			],
			white,
			2.1,
		);
	}
	ctx.restore();
}
function mechanism(
	ctx: Pen,
	cycle: number,
	t: number,
	view: Rotary["cues"][number]["view"],
	pixel: boolean,
	fast = false,
) {
	const parts = [0, 1, 2].map((i) => chamber(cycle, i));
	const angle = parts[0].angle;
	const [cx, cy] = centre(angle);
	const all = view === "chambers";
	const track = view === "cycle";
	for (const [i, part] of parts.entries()) {
		charge(ctx, part, t, (i === 0 && track) || all, !fast);
		if (track && i !== 0) {
			path(ctx, part.outline, "#08132C88");
		}
	}
	const rotor = parts.flatMap((part) => part.inner);
	const steel = metal(
		ctx,
		cx,
		cy,
		95,
		pixel
			? ["#FAF9F5", "#A6AAC8", "#787B9D", "#D0D0E0"]
			: ["#F8FFFF", "#AFCCDD", "#8296B5", "#E7EDF3"],
	);
	path(ctx, rotor, steel);
	path(ctx, rotor, ink, 2.4);
	for (const [i, part] of parts.entries()) {
		const color = faces[i];
		const a = part.angle;
		const [x, y] = part.inner[0];
		const line = part.inner.map(([u, v]) => [cx + (u - cx) * 0.946, cy + (v - cy) * 0.946]);
		path(ctx, line, track && i === 0 ? stages[part.stage] : all ? color : "#525C7B", 2.3);
		path(
			ctx,
			line.slice(4, -4).map(([u, v]) => [cx + (u - cx) * 0.97, cy + (v - cy) * 0.97]),
			"#FCFCFF99",
			1.3,
		);
		circle(ctx, x, y, 3.1, ink);
		circle(ctx, x, y, 1.9, white);
		ctx.save();
		ctx.translate(cx, cy);
		ctx.rotate(a - Math.PI / 3);
		path(
			ctx,
			[
				[57, -14],
				[82, 0],
				[57, 14],
				[57, -14],
			],
			"#566583",
		);
		path(
			ctx,
			[
				[57, -14],
				[82, 0],
				[57, 14],
			],
			"#F8FAFE",
			1.2,
		);
		circle(ctx, 67, 0, 4.4, ink);
		circle(ctx, 67, 0, 2.6, "#293855");
		ctx.restore();
		if (!fast) {
			const mx = cx + 56.6 * Math.cos(a),
				my = cy + 56.6 * Math.sin(a);
			const selected = all || (track && i === 0);
			circle(ctx, mx, my, selected ? 11 : 4.7, ink);
			circle(ctx, mx, my, selected ? 9.5 : 3.7, track && i === 0 ? stages[part.stage] : color);
			if (selected) {
				ctx.fillStyle = ink;
				ctx.font = "14px Jakarta800";
				ctx.textAlign = "center";
				ctx.textBaseline = "alphabetic";
				ctx.fillText(String(i + 1), mx, my + 5);
			}
		}
	}
	ctx.save();
	ctx.translate(cx, cy);
	circle(ctx, 0, 0, 50.2, "#48566F");
	ring(ctx, 0, 0, 50.5, "#F7FBFF", 1.1);
	gear(ctx, 36, 3 * offset, angle, ink);
	circle(ctx, 0, 0, 39.5, metal(ctx, 0, 0, 42, ["#14253F", "#3E4863", "#181F35"]));
	ctx.restore();
	// The small gear is fixed to the housing. The ring travels with the rotor.
	gear(ctx, 24, 2 * offset, 0, metal(ctx, 0, 0, 31, ["#E5EDFF", "#536985", "#F0FBFF"]));
	ring(ctx, 0, 0, 22, "#526682", 1.7);
	circle(ctx, 0, 0, 19, ink);
	circle(ctx, 0, 0, 16.9, "#273653");
	path(
		ctx,
		[
			[0, 0],
			[cx, cy],
		],
		view === "gears" ? gold : "#ABBAD5",
		3.9,
	);
	circle(ctx, 0, 0, 4.7, white);
	circle(ctx, cx, cy, 3.7, gold);
	if (!fast) {
		const pulse = (track ? parts.slice(0, 1) : parts).reduce(
			(m, p) => Math.max(m, 1 - Math.abs(p.phase - 0.5) / 0.039),
			0,
		);
		if (pulse > 0) {
			spark(ctx, t, pulse);
		}
	}
}

// Average a complete shaft turn once for exposures spanning a full revolution.
// The cached image contains no position markers or wall-clock dependent particles.
const blurred = new Map<boolean, Canvas>();
function exposure(pixel: boolean) {
	let image = blurred.get(pixel);
	if (!image) {
		image = createCanvas(450, 540);
		const combined = image.getContext("2d");
		const frame = createCanvas(image.width, image.height);
		const ctx = frame.getContext("2d");
		ctx.scale(2, 2);
		ctx.translate(112.5, 135);
		ctx.lineJoin = "round";
		for (let i = 0; i < 32; i++) {
			ctx.clearRect(-113, -135, 226, 270);
			mechanism(ctx, i / 96, 0, "overview", pixel, true);
			combined.globalAlpha = 1 / (i + 1);
			combined.drawImage(frame, 0, 0);
		}
		blurred.set(pixel, image);
	}
	return image;
}
export function rotaryMotion(
	ctx: Pen,
	cycle: number,
	t: number,
	view: Rotary["cues"][number]["view"],
	pixel: boolean,
	rpm: number,
	fps: number,
) {
	const blur = 0.76 * ease((rpm / (60 * fps) - 0.07) / 0.72);
	mechanism(ctx, cycle, t, view, pixel);
	if (blur > 0) {
		ctx.save();
		ctx.globalAlpha = blur;
		ctx.drawImage(exposure(pixel), -112.5, -135, 225, 270);
		ctx.restore();
		spark(ctx, t, 0.46 * blur);
		for (let i = 0; i < 42; i++) {
			const speed = fraction(noise(i + 4) + t * 0.55);
			const a = (i % 2 ? 0.02 : Math.PI + 0.25) + speed * 1.06;
			const [x, y] = wall(a);
			const depth = 3 + Math.sin(Math.PI * speed) * noise(54 + i) * 19;
			ctx.save();
			ctx.globalAlpha = blur * 0.74;
			rect(ctx, x - depth * Math.cos(a), y - depth * Math.sin(a), 3, 3, i % 2 ? gold : cyan);
			ctx.restore();
		}
	}
}
