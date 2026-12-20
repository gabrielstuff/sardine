import type { SKRSContext2D as Pen } from "@napi-rs/canvas";
import { Path2D } from "../canvas.ts";
import { circle, rect, tau, seededRandom as noise } from "../../../lab/domain/drawing.ts";

const shapes = new Map<string, InstanceType<typeof Path2D>>();
// Only fixed paths from this module are cached. Moving outlines use the current frame.
export function paint(
	ctx: Pen,
	d: string,
	fill: string | CanvasGradient | null,
	edge?: string | null,
	width = 3,
) {
	let shape = shapes.get(d);
	if (!shape) {
		shape = new Path2D(d);
		shapes.set(d, shape);
	}
	if (fill) {
		ctx.fillStyle = fill;
		ctx.fill(shape);
	}
	if (edge) {
		ctx.strokeStyle = edge;
		ctx.lineWidth = width;
		ctx.stroke(shape);
	}
	return shape;
}
export function oval(
	ctx: Pen,
	x: number,
	y: number,
	w: number,
	h: number,
	fill: string | CanvasGradient,
	angle = 0,
) {
	ctx.fillStyle = fill;
	ctx.beginPath();
	ctx.ellipse(x, y, w, h, angle, 0, tau);
	ctx.fill();
}
export function band(ctx: Pen, y: number, h: number, ...colors: Array<string>) {
	const g = ctx.createLinearGradient(0, y, 0, y + h);
	colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
	return g;
}

export function crown(ctx: Pen, adult = false) {
	ctx.save();
	const edge = adult ? "#824638" : "#813F35";
	const body = adult
		? "M-58 -224 Q-29 -238 -6 -226 Q8 -223 23 -231 C57 -244 110 -225 109 -181 Q106 -63 66 -10 Q32 14 -48 3 C-84 -1 -114 -99 -111 -177 Q-112 -227 -58 -224Z"
		: "M-56 -188 Q-31 -193 1 -188 L47 -190 Q93 -191 91 -139 C87 -82 75 -19 43 -2 Q19 10 -30 4 C-77 -3 -97 -110 -90 -152 Q-85 -184 -56 -188Z";
	const outline = paint(
		ctx,
		body,
		band(ctx, -193, 215, "#FFF9E6", "#FFEECF", "#EDBD78", "#B67547"),
		edge,
		5,
	);
	ctx.clip(outline);
	if (adult) {
		ctx.scale(1.2, 1.22);
	}
	paint(
		ctx,
		"M-89 -171 Q-43 -182 -4 -177 Q82 -192 79 -140 C78 -49 23 -1 -34 -19 Q-76 -28 -89 -171Z",
		"#F3DDBC",
	);
	paint(
		ctx,
		"M-97 -184 Q-60 -175 -31 -180 C-24 -182 4 -166 27 -178 Q77 -192 70 -135 C66 -55 14 -17 -28 -31 C-69 -52 -77 -91 -97 -184Z",
		"#FFF6DF",
	);
	paint(
		ctx,
		"M-63 -56 C-40 -35 -26 -54 -18 -64 Q-10 -69 12 -52 Q3 -29 -20 -32 Q-58 -36 -63 -56Z",
		"#FFFAE9",
	);
	paint(ctx, "M22 -176 Q73 -202 89 -151 L85 -108 Q73 -156 22 -176Z", "#F2DCC2");
	paint(ctx, "M-80 -125 Q-83 -190 -24 -176 Q-54 -163 -66 -125 Q-77 -116 -80 -125Z", "#FFFFFF");
	oval(ctx, -57, -148, 5, 12, "#FFFFFF", 0.53);
	oval(ctx, -72, -102, 3, 7, "#FFFFFF", -0.14);
	paint(ctx, "M-70 -43 Q-38 17 20 -3 Q59 -12 70 -54 Q43 -12 4 -12 Q-49 -7 -70 -43Z", "#FFD891");
	ctx.restore();
}

export function root(ctx: Pen, length: number, width: number, eroded = false) {
	ctx.save();
	ctx.scale(width / 52, 1);
	const end = length;
	if (eroded) {
		ctx.beginPath();
		ctx.moveTo(-110, -20);
		ctx.lineTo(-110, end);
		for (let x = -70; x <= 74; x += 6) {
			ctx.lineTo(x, end + 4 * Math.sin(x * 0.24) + noise(x) * 7);
		}
		ctx.lineTo(110, -20);
		ctx.closePath();
		ctx.clip();
	} else {
		ctx.scale(1, length / 310);
	}
	const shape = paint(
		ctx,
		"M-58 -29 Q-38 92 -31 200 C-25 256 -25 306 -11 310 Q5 315 18 261 Q40 142 44 79 Q49 9 59 -28Z",
		"#CC814A",
		"#733837",
		5,
	);
	ctx.clip(shape);
	paint(ctx, "M-54 -20 L-35 206 Q-21 330 0 302 Q28 125 35 0Z", "#F4B95F");
	paint(
		ctx,
		"M-51 -6 Q-25 35 -23 12 L20 11 Q9 68 8 115 Q-6 233 -13 262 Q-23 181 -32 137Z",
		"#FFDC91",
	);
	paint(ctx, "M-33 5 C-29 34 -30 103 -15 135 Q2 49 -5 22Z", "#FFF2C4");
	if (eroded) {
		ctx.beginPath();
		ctx.moveTo(-70, end);
		for (let x = -70; x <= 74; x += 6) {
			ctx.lineTo(x, end - 1 + 4 * Math.sin(x * 0.24) + noise(x) * 7);
		}
		ctx.strokeStyle = "#935036";
		ctx.lineWidth = 6;
		ctx.stroke();
	}
	ctx.restore();
}

export function forceps(ctx: Pen, open: number) {
	ctx.save();
	ctx.translate(0, -389);
	for (const side of [-1, 1]) {
		ctx.save();
		ctx.scale(side, 1);
		ctx.rotate(-0.16 * open);
		const jaw =
			"M-120 -322 Q-93 -174 -61 -85 L-13 -21 L92 90 C193 184 160 296 84 292 Q56 284 76 252 Q152 182 47 109 L-69 30 Q-146 -56 -166 -265 Z";
		paint(ctx, jaw, "#627188", "#192131", 9);
		paint(ctx, "M40 56 C201 158 145 277 87 281 C153 239 138 141 38 93Z", "#9BAFBE");
		paint(ctx, "M60 86 Q145 138 146 207 Q131 149 53 99Z", "#F3FFFF");
		paint(ctx, "M-118 -225 Q-74 -82 -19 -53 L-42 -24 Q-101 -106 -118 -225Z", "#D4E5E9");
		paint(
			ctx,
			"M-131 -298 Q-113 -195 -73 -145 L-150 -100 Q-213 -163 -234 -291Z",
			"#008E88",
			"#133447",
			8,
		);
		paint(ctx, "M-187 -278 Q-143 -173 -96 -148 L-128 -120 Q-181 -174 -187 -278Z", "#67EED1");
		ctx.restore();
	}
	for (const [r, c] of [
		[61, "#253343"],
		[52, "#8EA2B1"],
		[45, "#C5D5DA"],
		[31, "#263343"],
		[23, "#F9FAED"],
	] as const) {
		circle(ctx, 0, 0, r, c);
	}
	ctx.rotate(-0.74);
	rect(ctx, -24, -4, 48, 8, "#526278", 3);
	ctx.restore();
}
export function front(ctx: Pen, empty: boolean, drop: number) {
	paint(
		ctx,
		"M-490 -58 Q-382 -100 -313 -27 Q-219 23 -138 -37 Q-116 -68 -89 -33 Q-57 -2 0 -4 Q72 -3 91 -39 Q117 -64 139 -31 Q224 23 301 -25 Q368 -99 490 -58 V1100 H-490Z",
		band(ctx, -41, 370, "#FF8D82", "#EF5A63", "#AB293E", "#F78074"),
		"#8C283F",
		6,
	);
	paint(
		ctx,
		"M-440 0 Q-326 105 -113 10 Q-37 67 15 38 Q85 40 122 9 Q263 110 438 4 L464 100 Q391 76 232 100 Q99 61 6 119 Q-120 51 -237 101 Q-331 104 -445 70Z",
		"#FF98907B",
	);
	paint(
		ctx,
		"M-335 -39 Q-269 25 -181 -7 C-129 -40 -123 -60 -92 -30 Q-69 -2 0 -2 Q67 0 91 -34 Q115 -62 137 -30 Q203 30 314 -32",
		null,
		"#FFBA9C",
		9,
	);
	for (let i = 0; i < 80; i++) {
		const x = (noise(i) - 0.5) * 835;
		oval(ctx, x, 53 + 128 * noise(i + 300), noise(i + 700) * 11, 1.5 + noise(i) * 3, "#FFD6A23C");
	}
	for (const side of [-1, 1]) {
		oval(ctx, side * 126, -23, 18, 4, "#FFF1C9", 0.48 * side);
	}
	if (empty) {
		oval(ctx, 0, -18, 72, 19, "#9D2239");
		oval(ctx, 0, -17, 60, 13, "#590F2A");
		if (drop > 0) {
			ctx.save();
			ctx.translate(0, -24);
			ctx.scale(drop, drop);
			circle(ctx, 0, 0, 34, "#77122F");
			circle(ctx, 0, -2, 31, "#D31F43");
			oval(ctx, -3, -9, 25, 20, "#FD464E");
			oval(ctx, -10, -15, 11, 6, "#FFE3B8", -0.6);
			ctx.restore();
		}
	}
}
