import type { Scene } from "../domain/scene.ts";
import type { Pen } from "../domain/surface.ts";
import {
	ease,
	seededRandom,
	cream,
	red,
	ink,
	rect,
	circle,
	path,
	drawText,
	tag,
	gradient,
	header,
	caption,
} from "../domain/drawing.ts";
import { arpeggio } from "../domain/music.ts";
const { sin, cos } = Math;
const episode = "01";

function drawCityRoute(context: Pen, time: number, section: number) {
	rect(context, 0, 0, 720, 1280, gradient(context, 0, 1250, ["#050c21", "#183557", "#061223"]));
	const stops = [
		[-5, -3],
		[-1, -3],
		[-1, 2],
		[4, 2],
		[4, 5],
	];
	const cameraAngle = 0.46 + 0.39 * sin(time * 0.36 - 0.7),
		cosAngle = cos(cameraAngle),
		sinAngle = sin(cameraAngle);
	const zoom = 79 - 23 * ease(time / 3) + 20 * ease((time - 8) / 4);
	const routeProgress = ease((time % 3) / 2.7),
		interpolateStop = (i: number) =>
			stops[section][i] * (1 - routeProgress) + stops[section + 1][i] * routeProgress;
	const cameraX = interpolateStop(0),
		cameraY = interpolateStop(1),
		project = (x: number, y: number, z = 0) => [
			360 + ((x - cameraX) * cosAngle - (y - cameraY) * sinAngle) * zoom,
			684 + ((x - cameraX) * sinAngle + (y - cameraY) * cosAngle) * zoom * 0.58 - z * zoom,
		];
	const buildings = [];
	for (let i = -16; i <= 15; i++) {
		path(context, [project(i, -16), project(i, 16)], "#2d617d", 1.3);
		path(context, [project(-16, i), project(16, i)], "#2d617d", 1.3);
		for (let j = -16; j <= 15; j++) {
			const [px, py] = project(i, j);
			if (px < -150 || px > 875 || py < 160 || py > 1450) {
				continue;
			}
			const seed = 311 * i + j;
			if (seededRandom(seed) < 0.15) {
				continue;
			}
			const buildingHeight = 0.12 + 2.25 * seededRandom(seed + 223) ** 4;
			buildings.push({ i, j, py, buildingHeight });
		}
	}
	buildings.sort((one, two) => one.py - two.py);
	for (const { i, j, buildingHeight } of buildings) {
		const cornersAtHeight = (z: number) => [
			project(i + 0.15, j + 0.15, z),
			project(i + 0.85, j + 0.15, z),
			project(i + 0.85, j + 0.85, z),
			project(i + 0.15, j + 0.85, z),
		];
		const top = cornersAtHeight(buildingHeight),
			base = cornersAtHeight(0);
		path(context, [top[1], top[2], base[2], base[1]], "#142b4c");
		path(context, [top[2], top[3], base[3], base[2]], "#091935");
		path(context, top, buildingHeight > 1.5 ? "#467da3" : "#245075");
		path(context, [...top, top[0]], "#5597b6", 0.9);
		for (let z = 0.14; z < buildingHeight - 0.06; z += 0.23) {
			path(
				context,
				[project(i + 0.27, j + 0.85, z), project(i + 0.74, j + 0.85, z)],
				z > 0.9 ? "#e6b967" : "#286186",
				1.7,
			);
		}
	}
	const route = stops.map(([x, y]) => project(x, y, 0.05));
	path(context, route, "#101a32", 15);
	path(context, route, "#a3aec9", 6);
	const passed = [...route.slice(0, section + 1), project(cameraX, cameraY, 0.05)];
	context.shadowColor = "#ff6932";
	context.shadowBlur = 22;
	path(context, passed, "#ff6638", 9);
	context.shadowBlur = 0;
	route.forEach(([x, y], i) => {
		circle(context, x, y, 12, cream);
		circle(context, x, y, 7, i <= section ? red : ink);
	});
	circle(context, 360, 681, 24 + 13 * (time % 1), "#ff762545");
	circle(context, 360, 681, 15, "#ff6125");
	circle(context, 360, 681, 7, cream);
	path(
		context,
		[
			[360, 654],
			[360, 578],
		],
		cream,
		2,
	);
	rect(context, 276, 528, 168, 53, cream, 6);
	tag(context, "TRAIN  07", 360, 554, ink, "center");
	rect(context, 0, 0, 720, 458, gradient(context, 0, 458, ["#050c21", "#050c21ed", "#050c2100"]));
	rect(
		context,
		0,
		886,
		720,
		394,
		gradient(context, 886, 1280, ["#050c2100", "#050c21", "#050c21"]),
	);
	header(context, episode, "NIGHT TRANSIT", time, cream);
	drawText(context, "The night line", 40, 182, 79, cream);
	drawText(
		context,
		["East Pier", "Foundry", "Old Town", "Market"][section],
		46,
		265,
		54,
		"#ff8059",
	);
	tag(context, "NEXT  /  0" + (section + 2), 648, 267, cream, "right");
	for (let i = 0; i < 5; i++) {
		if (i < 4) {
			rect(context, 78 + i * 139, 934, 139, 4, i < section ? red : "#7893aa");
		}
		circle(
			context,
			78 + i * 139,
			936,
			10,
			i <= section || (routeProgress === 1 && i === section + 1) ? red : cream,
		);
	}
	circle(context, 78 + 139 * (section + routeProgress), 936, 15, red);
	circle(context, 78 + 139 * (section + routeProgress), 936, 7, cream);
	tag(context, "HARBOR", 65, 977, cream);
	tag(context, "MARKET", 642, 977, cream, "right");
	caption(
		context,
		[
			"Last train from the harbor.",
			"Turn north at East Pier.",
			"Cross the Foundry district.",
			"Four stops. The market is open.",
		][section],
		time,
	);
}

export default {
	acceleratedCanvasMinWidth: 720,
	title: "The night line",
	style: "3D route",
	episode,
	draw: drawCityRoute,
	music: arpeggio({ rootMidi: 50, stride: 1 }),
} satisfies Scene;
