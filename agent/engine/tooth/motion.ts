import type { Layout } from "../../domain/composition.ts";
type Tooth = Layout<"tooth">;
import { ease, clamp } from "../../../lab/domain/drawing.ts";

// All geometry uses the neck of the primary incisor as the origin.
// Each phase depends only on the current shot time, including in parallel renders.
export function pose(stage: Tooth["stage"], pixel: boolean, time: number, duration: number) {
	const u = clamp(time / duration);
	const ramp = (a: number, b: number) => ease((u - a) / (b - a));
	const s = {
		free: false,
		zoom: 1.04,
		focus: 135,
		section: 1,
		resorbed: 1,
		pull: 0,
		turn: 0,
		eruption: 0,
		clot: 0,
		healed: 0,
		tool: 0,
		opening: 0,
		drop: 0,
	};
	switch (stage) {
		case "intro": {
			const scan = ramp(0.22, 0.96);
			s.section = scan;
			s.resorbed = 0;
			s.zoom = 1.65 - 0.61 * scan;
			s.focus = -93 + 228 * scan;
			s.turn = 0.046 * Math.sin(time * 10) * (1 - scan);
			break;
		}
		case "extraction": {
			const zoom = ramp(0.64, 1);
			s.zoom = 1.65 + zoom * 3.87;
			s.focus = -104 + zoom * 97;
			s.tool = 1;
			s.opening = 1 - ramp(0.01, 0.17);
			s.pull = ramp(0.16, 0.71);
			s.turn = 0.086 * Math.sin(u * 11) * ramp(0, 0.15);
			s.section = ramp(0.86, 1);
			s.drop = ramp(0.63, 0.9);
			break;
		}
		case "clot": {
			const widen = ramp(0.68, 1);
			s.pull = 1;
			s.clot = ramp(0.01, 0.88);
			s.zoom = 5.52 - 0.82 * ramp(0.36, 0.79) - 3.66 * widen;
			s.focus = -7 + 142 * widen;
			break;
		}
		case "rewind":
			s.pull = 1 - ramp(0.04, 0.52);
			s.clot = 1 - ramp(0, 0.45);
			s.resorbed = 1 - ramp(0.54, 1);
			break;
		case "resorption": {
			s.resorbed = ramp(0.1, 0.94);
			const close = ramp(0, 0.23) * (1 - ramp(0.56, 1));
			s.zoom += 1.56 * close;
			s.focus += close * (157 - 260 * s.resorbed);
			break;
		}
		case "loose":
			s.turn = (0.055 + 0.112 * Math.sin(Math.PI * u)) * Math.sin(u * 6 * Math.PI);
			s.zoom += 0.18 * Math.sin(Math.PI * u);
			s.focus -= 59 * Math.sin(Math.PI * u);
			break;
		case "shedding": {
			s.free = !pixel;
			const lift = pixel ? 0.44 : 0.21;
			s.pull = ramp(lift, 0.87);
			s.turn = (pixel ? 0.06 : 0.2) * Math.sin(u * Math.PI * 3);
			s.tool = pixel ? ramp(0.02, 0.38) : 0;
			s.opening = 1 - ramp(0.31, 0.44);
			s.zoom += 0.42 * ramp(0, 0.86);
			s.focus -= 66 * ramp(0, 0.86);
			s.clot = pixel ? ramp(0.64, 1) : 0;
			if (!pixel) {
				s.zoom += 4.06 * ramp(0.82, 1);
				s.focus -= 76 * ramp(0.82, 1);
			}
			break;
		}
		case "healing": {
			const close = ramp(0.03, 0.24) * (1 - ramp(0.67, 1));
			s.pull = 1;
			s.clot = 1;
			s.healed = ramp(0.14, 0.94);
			s.zoom += 2.12 * close;
			s.focus -= 105 * close;
			break;
		}
		case "eruption": {
			const travel = ramp(0.57, 1);
			s.pull = 1;
			s.healed = 1;
			s.clot = 1;
			s.eruption = ramp(0.09, 0.97);
			s.zoom += 0.25 * travel;
			s.focus -= 165 * travel;
			break;
		}
		case "smile": {
			const zoom = ramp(0, 0.67);
			s.pull = 1;
			s.healed = 1;
			s.eruption = 1;
			s.section = 1 - ramp(0.03, 0.41);
			s.zoom = 1.29 + 0.33 * zoom;
			s.focus = -30 - 59 * zoom;
			break;
		}
	}
	return {
		...s,
		root: 294 - 280 * s.resorbed,
		adultTop: 359 - 114 * s.resorbed - 25 * s.healed - 450 * s.eruption,
	};
}
