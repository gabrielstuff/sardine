import { tau } from "../../../lab/domain/drawing.ts";

// Distances in mm. The long axis is vertical and screen angles increase clockwise.
export const radius = 105,
	offset = 15;
const halfWidth = radius * Math.sin(Math.PI / 3);
export const fraction = (t: number) => t - Math.floor(t);
export function wall(angle: number): [number, number] {
	return [
		radius * Math.cos(angle) - offset * Math.cos(3 * angle),
		radius * Math.sin(angle) - offset * Math.sin(3 * angle),
	];
}
export function centre(angle: number): [number, number] {
	return [offset * Math.cos(3 * angle), offset * Math.sin(3 * angle)];
}
export function face(angle: number, u: number): [number, number] {
	const [x, y] = centre(angle);
	const s = Math.sin(angle),
		c = Math.cos(angle);
	const v = 2 * u - 1;
	// Slightly bowed flank with a shallow combustion recess.
	const h = radius * 0.5 + (1 - v * v) * (19.5 - 4.1 * Math.exp(-12 * v * v));
	const w = halfWidth * v;
	return [x + c * h - s * w, y + s * h + c * w];
}
export function chamber(cycle: number, index: number) {
	const phase = fraction(cycle + index / 3);
	const angle = (phase + 0.5) * tau;
	const outer = [],
		inner = [];
	for (let i = 0; i <= 48; i++) {
		const u = i / 48;
		outer.push(wall(angle + ((u - 0.5) * tau) / 3));
		inner.push(face(angle, u));
	}
	return {
		angle,
		phase,
		stage: Math.floor(phase * 4),
		outer,
		inner,
		outline: outer.concat(inner.toReversed()),
	};
}
