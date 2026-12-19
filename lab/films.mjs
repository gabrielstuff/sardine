// Time is derived from the frame index. Every call paints a complete 9:16 picture.
export const fps = 30;
export const seconds = 12;
export const frames = fps * seconds;
const { sin, cos, PI, round, floor, max, min } = Math;
const tau = 2 * PI;
const clamp = (t) => max(0, min(1, t));
function ease(t) {
	const u = clamp(t);
	return u * u * (3 - 2 * u);
}
const rand = (n) => {
	const s = sin(n * 124.631 + 22.34) * 9845.23;
	return s - floor(s);
};
const cream = "#fff5da",
	mint = "#91ffcf",
	red = "#ff532f",
	ink = "#101c2a";
function rect(c, x, y, w, h, fill, r = 0) {
	c.fillStyle = fill;
	if (!r) {
		c.fillRect(x, y, w, h);
		return;
	}
	c.beginPath();
	c.roundRect(x, y, w, h, r);
	c.fill();
}
function circle(c, x, y, r, fill) {
	c.fillStyle = fill;
	c.beginPath();
	c.arc(x, y, r, 0, tau);
	c.fill();
}
function path(c, points, color, width = 0) {
	c.beginPath();
	for (const [x, y] of points) {
		c.lineTo(x, y);
	}
	if (width) {
		c.strokeStyle = color;
		c.lineWidth = width;
		c.stroke();
	} else {
		c.closePath();
		c.fillStyle = color;
		c.fill();
	}
}
function txt(c, value, x, y, size, color, align = "left", weight = 800, mono = false, fit = 630) {
	c.fillStyle = color;
	c.font =
		weight +
		" " +
		size +
		"px " +
		(mono ? '"DejaVu Sans Mono", monospace' : 'Arial, "DejaVu Sans", sans-serif');
	c.textAlign = align;
	c.textBaseline = "middle";
	c.fillText(String(value), x, y, fit);
}
function tag(c, value, x, y, color, align = "left") {
	txt(c, value, x, y, 20, color, align, 600, true);
}
function gradient(c, y, bottom, colors) {
	const g = c.createLinearGradient(0, y, 0, bottom);
	colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
	return g;
}
function header(c, id, section, t, color) {
	tag(c, "SARDINE   /   " + id, 44, 65, color);
	tag(c, section, 657, 65, color, "right");
	rect(c, 44, 98, 613, 2, color + "4d");
	rect(c, 44, 97, (613 * t) / seconds, 4, color);
}
function caption(c, text, t, bg = cream, fg = ink) {
	const y = 1053 + 12 * (1 - ease((t % 3) * 6));
	rect(c, 42, y - 43, 596, 86, bg, 12);
	txt(c, text, 340, y, 34, fg, "center", 700, false, 556);
}
function city(c, t, b) {
	rect(c, 0, 0, 720, 1280, gradient(c, 0, 1250, ["#050c21", "#183557", "#061223"]));
	const stops = [
		[-5, -3],
		[-1, -3],
		[-1, 2],
		[4, 2],
		[4, 5],
	];
	const a = 0.46 + 0.39 * sin(t * 0.36 - 0.7),
		u = cos(a),
		v = sin(a);
	const s = 79 - 23 * ease(t / 3) + 20 * ease((t - 8) / 4);
	const p = ease((t % 3) / 2.7),
		lerp = (i) => stops[b][i] * (1 - p) + stops[b + 1][i] * p;
	const ox = lerp(0),
		oy = lerp(1),
		pos = (x, y, z = 0) => [
			360 + ((x - ox) * u - (y - oy) * v) * s,
			684 + ((x - ox) * v + (y - oy) * u) * s * 0.58 - z * s,
		];
	const box = [];
	for (let i = -16; i <= 15; i++) {
		path(c, [pos(i, -16), pos(i, 16)], "#2d617d", 1.3);
		path(c, [pos(-16, i), pos(16, i)], "#2d617d", 1.3);
		for (let j = -16; j <= 15; j++) {
			const [px, py] = pos(i, j);
			if (px < -150 || px > 875 || py < 160 || py > 1450) {
				continue;
			}
			const seed = 311 * i + j;
			if (rand(seed) < 0.15) {
				continue;
			}
			const h = 0.12 + 2.25 * rand(seed + 223) ** 4;
			box.push({ i, j, py, h });
		}
	}
	box.sort((one, two) => one.py - two.py);
	for (const { i, j, h } of box) {
		const corn = (z) => [
			pos(i + 0.15, j + 0.15, z),
			pos(i + 0.85, j + 0.15, z),
			pos(i + 0.85, j + 0.85, z),
			pos(i + 0.15, j + 0.85, z),
		];
		const top = corn(h),
			base = corn(0);
		path(c, [top[1], top[2], base[2], base[1]], "#142b4c");
		path(c, [top[2], top[3], base[3], base[2]], "#091935");
		path(c, top, h > 1.5 ? "#467da3" : "#245075");
		path(c, [...top, top[0]], "#5597b6", 0.9);
		for (let z = 0.14; z < h - 0.06; z += 0.23) {
			path(
				c,
				[pos(i + 0.27, j + 0.85, z), pos(i + 0.74, j + 0.85, z)],
				z > 0.9 ? "#e6b967" : "#286186",
				1.7,
			);
		}
	}
	const route = stops.map(([x, y]) => pos(x, y, 0.05));
	path(c, route, "#101a32", 15);
	path(c, route, "#a3aec9", 6);
	const passed = [...route.slice(0, b + 1), pos(ox, oy, 0.05)];
	c.shadowColor = "#ff6932";
	c.shadowBlur = 22;
	path(c, passed, "#ff6638", 9);
	c.shadowBlur = 0;
	route.forEach(([x, y], i) => {
		circle(c, x, y, 12, cream);
		circle(c, x, y, 7, i <= b ? red : ink);
	});
	circle(c, 360, 681, 24 + 13 * (t % 1), "#ff762545");
	circle(c, 360, 681, 15, "#ff6125");
	circle(c, 360, 681, 7, cream);
	path(
		c,
		[
			[360, 654],
			[360, 578],
		],
		cream,
		2,
	);
	rect(c, 276, 528, 168, 53, cream, 6);
	tag(c, "TRAIN  07", 360, 554, ink, "center");
	rect(c, 0, 0, 720, 458, gradient(c, 0, 458, ["#050c21", "#050c21ed", "#050c2100"]));
	rect(c, 0, 886, 720, 394, gradient(c, 886, 1280, ["#050c2100", "#050c21", "#050c21"]));
	header(c, "01", "NIGHT TRANSIT", t, cream);
	txt(c, "The night line", 40, 182, 79, cream);
	txt(c, ["East Pier", "Foundry", "Old Town", "Market"][b], 46, 265, 54, "#ff8059");
	tag(c, "NEXT  /  0" + (b + 2), 648, 267, cream, "right");
	for (let i = 0; i < 5; i++) {
		if (i < 4) {
			rect(c, 78 + i * 139, 934, 139, 4, i < b ? red : "#7893aa");
		}
		circle(c, 78 + i * 139, 936, 10, i <= b || (p === 1 && i === b + 1) ? red : cream);
	}
	circle(c, 78 + 139 * (b + p), 936, 15, red);
	circle(c, 78 + 139 * (b + p), 936, 7, cream);
	tag(c, "HARBOR", 65, 977, cream);
	tag(c, "MARKET", 642, 977, cream, "right");
	caption(
		c,
		[
			"Last train from the harbor.",
			"Turn north at East Pier.",
			"Cross the Foundry district.",
			"Four stops. The market is open.",
		][b],
		t,
	);
}

function charts(c, t, b) {
	const durations = [
		103.361, 41.701, 40.061, 108.541, 34.781, 35.841, 57.121, 5.941, 24.021, 44.821,
	];
	const total = durations.reduce((a, v) => a + v, 0),
		pair = durations[0] + durations[3];
	const ocean = "#006f62",
		paper = "#f6f2e7",
		brick = "#cd3b20";
	rect(c, 0, 0, 720, 1280, paper);
	header(c, "02", "DATA   /   RUNTIME", t, ink);
	txt(c, ["Ten Shorts", "Rank by length", "Two outliers", "Their share"][b], 41, 180, 69, ink);
	const order = durations.map((_, i) => i).sort((a, d) => durations[d] - durations[a]);
	if (b < 3) {
		tag(c, "SECONDS", 47, 282, ocean);
		for (let j = 0; j <= 4; j++) {
			const x = 96 + 118 * j;
			rect(c, x, 322, 1, 577, "#d1d1c7");
			tag(c, j * 30, x, 307, ink, "center");
		}
		durations.forEach((len, i) => {
			const r = ease((t - 3 - i * 0.06) / 1.16);
			const y = 358 + 57 * (i + (order.indexOf(i) - i) * r);
			const w = ((len * 118) / 30) * ease((t - i * 0.075) / 1.22);
			const hot = len > 100;
			const a = hot ? brick : ocean;
			c.globalAlpha = hot ? 1 : 1 - 0.73 * ease((t - 6) / 0.55);
			rect(c, 96, y - 17, w, 34, a, 3);
			if (r === 0 || r === 1) {
				tag(c, String(i + 1).padStart(2, "0"), 44, y, ink);
				if (w > 12) {
					tag(c, len.toFixed(1), 106 + w, y, ink);
				}
			}
			c.globalAlpha = 1;
		});
		txt(
			c,
			b === 2 ? "211.9 seconds combined" : "496.2 seconds in total",
			47,
			959,
			40,
			b === 2 ? brick : ink,
		);
	} else {
		const progress = ease((t - 9) / 1.15);
		const share = pair / total;
		c.lineWidth = 88;
		for (const [start, end, color] of [
			[0, 1, ocean],
			[0, progress * share, brick],
		]) {
			c.beginPath();
			c.arc(349, 581, 221, -PI / 2 + start * tau, -PI / 2 + end * tau);
			c.strokeStyle = color;
			c.stroke();
		}
		txt(c, (100 * share * progress).toFixed(1) + "%", 349, 565, 92, ink, "center");
		tag(c, "OF ALL SECONDS", 349, 642, ocean, "center");
		rect(c, 72, 914, 24, 24, brick);
		tag(c, "LONGEST TWO", 114, 926, ink);
		rect(c, 352, 914, 24, 24, ocean);
		tag(c, "OTHER EIGHT", 394, 926, ink);
	}
	caption(
		c,
		[
			"How long are these ten clips?",
			"Sort the clips by duration.",
			"Only two exceed 100 seconds.",
			"They take 42.7% of the time.",
		][b],
		t,
		ink,
		paper,
	);
}

function dive(c, t, b) {
	c.save();
	c.scale(4, 4);
	rect(
		c,
		0,
		0,
		180,
		320,
		gradient(c, (-60 * t) / 3, 320, ["#37d9bf", "#146894", "#0a214c", "#030d29"]),
	);
	for (let k = 0; k < 8; k++) {
		const x = k * 37 - 60 + round(5 * sin(t + k));
		path(
			c,
			[
				[x, 0],
				[x + 10, 0],
				[x - 24, 215],
				[x - 52, 215],
			],
			"#8affec0d",
		);
	}
	for (let i = 0; i < 108; i++) {
		const y = floor((rand(301 + i) * 330 + 1000 - t * (3 + rand(i) * 11)) % 330);
		rect(c, floor(rand(i * 6) * 180), y, 1, 1, i % 3 ? "#8cd4ce" : "#d4f7cd");
	}
	for (let layer = 0; layer < 3; layer++) {
		for (let x = 0; x < 180; x += 2) {
			const n = x + floor(t * (layer + 1) * 5) * 2;
			const y = round(203 + layer * 26 + sin(n * 0.06) * 13 + cos(n * 0.13) * 8 + rand(n) * 4);
			rect(c, x, y, 2, 320, ["#10466d", "#092949", "#041531"][layer]);
			if (n % 22 === 0) {
				for (let j = 0; j < 18; j++) {
					rect(
						c,
						x + round(sin(t + j * 0.31) * 2),
						y - j,
						2,
						2,
						["#1b5779", "#116071", "#0e354b"][layer],
					);
				}
			}
		}
	}
	for (let j = 0; j < 4; j++) {
		const x = round(201 + j * 64 - t * 25),
			y = round(129 + 27 * sin(t * 1.6 + j * 2) + j * 13);
		const color = j % 2 ? "#ff8b89" : "#ba94f7";
		for (let i = 0; i < 5; i++) {
			for (let k = 0; k < 13; k++) {
				rect(c, x - 8 + i * 4 + round(1.7 * sin(t * 4 + i + k * 0.4)), y + k, 1, 2, color);
			}
		}
		rect(c, x - 10, y - 4, 21, 5, color);
		rect(c, x - 8, y - 7, 17, 5, color);
		rect(c, x - 5, y - 9, 11, 4, color);
		rect(c, x - 5, y - 7, 5, 2, "#ffe7ca");
	}
	const x = round(58 + 15 * sin(t * 0.81)),
		y = round(137 + 35 * ease(t / 6) + sin(t * 2) * 4);
	c.translate(x, y);
	path(
		c,
		[
			[23, -1],
			[94, -25],
			[106, 16],
			[22, 4],
		],
		"#fff2ac2b",
	);
	for (let i = 0; i < 8; i++) {
		const n = (t * 14 + 4 * i) % 32;
		rect(c, -31 - floor(n), round(-n * 0.68 + 5 * sin(n + i)), 2, 2, "#b5eadc");
	}
	rect(c, -28, -7, 11, 14, "#ee503e");
	rect(c, -31, -round(7 * cos(t * 16)), 3, round(14 * cos(t * 16)), "#ffc043");
	rect(c, -11, -19, 18, 8, "#f16536");
	rect(c, -7, -24, 3, 7, "#ffcc42");
	rect(c, -7, -24, 9, 3, "#ffcc42");
	rect(c, -18, -12, 34, 25, "#ba3927");
	rect(c, -23, -8, 45, 17, "#e16023");
	rect(c, -18, -11, 35, 19, "#ffa329");
	rect(c, -21, -7, 42, 11, "#ffcf4d");
	rect(c, -14, -9, 16, 2, "#fff9a7");
	rect(c, -12, 13, 24, 2, "#ef6e21");
	rect(c, 22, -3, 3, 7, "#fff9bc");
	for (let i = 0; i < 3; i++) {
		const px = -11 + 11 * i;
		rect(c, px - 4, -4, 9, 9, "#983a29");
		rect(c, px - 3, -3, 7, 7, "#073c5e");
		rect(c, px - 2, -2, 4, 3, "#abdcd9");
		rect(c, px + 1, 1, 2, 2, "#218eaf");
	}
	c.restore();
	header(c, "03", "DIVE LOG", t, cream);
	txt(c, ["Into the blue", "Drift lights", "The crossing", "Safe passage"][b], 43, 182, 73, cream);
	tag(c, "DEPTH   " + String(round(240 * ease(t / 11))).padStart(3, "0") + " M", 49, 258, mint);
	caption(
		c,
		[
			"We dive before sunrise.",
			"The drifting lights have arms.",
			"We pass beneath the swarm.",
			"At 240 m, the way is clear.",
		][b],
		t,
	);
}
function engine(c, t, b) {
	const bg = "#101617",
		gold = "#ffbe57",
		steel = "#92aaaf";
	rect(c, 0, 0, 720, 1280, bg);
	for (let i = 0; i < 720; i += 32) {
		for (let y = 128; y < 1030; y += 32) {
			rect(c, i, y, 2, 2, "#293839");
		}
	}
	header(c, "04", "ENGINE  /  CUTAWAY", t, steel);
	txt(c, ["Intake", "Compression", "Power", "Exhaust"][b], 43, 192, 83, cream);
	tag(c, "STROKE   0" + (b + 1) + "  /  04", 49, 264, gold);
	tag(c, round(60 * t) + "°", 654, 264, cream, "right");
	const a = (t * PI) / 3,
		px = 350 + 107 * sin(a),
		py = 812 - 107 * cos(a);
	const piston = py - Math.sqrt(255 ** 2 - (px - 350) ** 2);
	const top = piston - 32;
	const gas = ["#63cfea", "#68cdf8", "#ff9234", "#d88f69"][b];
	rect(c, 210, 346, 280, top - 346, gradient(c, 346, top, [gas + "cc", gas + "20"]));
	for (let k = 0; k < 64; k++) {
		const x = 217 + ((rand(k) * 271 + sin(t + k) * 4) % 267),
			f = (rand(k + 40) + t * 0.19) % 1;
		circle(c, x, 352 + f * (top - 363), b === 2 ? 3 : 2, gas);
	}
	for (const s of [-1, 1]) {
		const x = 350 + 154 * s,
			center = 350 + 89 * s;
		const open = (s < 0 && b === 0) || (s > 0 && b === 3);
		const lift = open ? 24 * sin(((t % 3) * PI) / 3) : 0;
		rect(c, x - 14, 339, 28, 352, steel);
		rect(c, x - 8, 342, 6, 340, "#4c646a");
		path(
			c,
			[
				[x + 104 * s, 307],
				[center, 307],
				[center, 338],
			],
			"#71909a",
			44,
		);
		path(
			c,
			[
				[x + 104 * s, 307],
				[center, 307],
				[center, 338],
			],
			bg,
			33,
		);
		rect(c, center - 5, 283 + lift, 10, 57, cream);
		rect(c, center - 30, 333 + lift, 60, 13, cream, 4);
		if (open) {
			for (let k = 0; k < 6; k++) {
				const f = (k / 6 + t * 0.8) % 1;
				path(
					c,
					[
						[center - 5 + f * 165, 300],
						[center + 7 + f * 165, 307],
						[center - 5 + f * 165, 314],
					].map(([xx, yy]) => [xx - (s < 0 ? 165 : 0), yy]),
					gas,
					3,
				);
			}
		}
	}
	rect(c, 336, 298, 28, 50, cream, 5);
	rect(c, 344, 345, 12, 16, steel);
	if (t >= 5.96 && t < 6.65) {
		c.globalAlpha = clamp((6.65 - t) * 1.6);
		for (let i = 0; i < 17; i++) {
			const a = (i * tau) / 17;
			path(
				c,
				[
					[350, 365],
					[350 + cos(a) * (20 + rand(i) * 100), 365 + sin(a) * 21],
				],
				"#fff898",
				5,
			);
		}
		c.globalAlpha = 1;
	}
	for (const r of [132, 126, 108, 103]) {
		circle(c, 350, 812, r, r === 132 || r === 108 ? "#466164" : bg);
	}
	path(
		c,
		[
			[350, 812],
			[px, py],
		],
		"#4f676a",
		58,
	);
	circle(c, 350, 812, 26, steel);
	circle(c, 350, 812, 12, bg);
	path(
		c,
		[
			[350, piston],
			[px, py],
		],
		"#41565b",
		34,
	);
	path(
		c,
		[
			[350, piston],
			[px, py],
		],
		"#acc0bb",
		17,
	);
	circle(c, px, py, 30, steel);
	circle(c, px, py, 19, bg);
	circle(c, px, py, 9, gold);
	rect(c, 214, top, 272, 69, gradient(c, top, top + 69, [cream, "#6e8587"]), 6);
	for (let j = 0; j < 3; j++) {
		rect(c, 214, top + 8 + j * 7, 272, 3, "#122022");
	}
	circle(c, 350, piston + 8, 18, "#41565b");
	circle(c, 350, piston + 8, 9, cream);
	tag(c, "TWO CRANKSHAFT TURNS", 350, 978, steel, "center");
	caption(
		c,
		[
			"The piston draws in the mixture.",
			"The piston compresses it.",
			"The hot gas pushes down.",
			"The piston expels exhaust.",
		][b],
		t,
		gold,
		bg,
	);
}

function poster(c, t, b) {
	const u = t % 3;
	const rate = [24, 30, 60, 30][b];
	const paper = [red, cream, "#d4f350", "#16151b"][b],
		fg = b === 3 ? cream : "#16151b";
	rect(c, 0, 0, 720, 1280, paper);
	header(c, "05", "MOTION DESIGN", t, fg);
	txt(c, "ONE SECOND", 40, 182, 78, fg);
	const phase = floor(u * rate) / rate;
	for (let row = 0; row < 3; row++) {
		const count = rate / 3;
		for (let i = 0; i < count; i++) {
			const w = 610 / count;
			const on = (i + row * count) / rate <= u % 1;
			rect(c, 44 + i * w, 270 + row * 70, w - 5, 61, on ? fg : fg + "26", 4);
			if (on && w > 40) {
				txt(
					c,
					1 + i + row * count,
					44 + i * w + w / 2 - 2,
					301 + row * 70,
					24,
					paper,
					"center",
					700,
					true,
				);
			}
		}
	}
	c.save();
	c.translate(354, 662 + 19 * (1 - ease(u * 3.1)));
	c.rotate(-0.07 + 0.07 * ease(u * 0.57));
	txt(c, String(rate), 0, 0, 394, fg, "center", 900);
	c.restore();
	txt(c, "FRAMES / SECOND", 351, 881, 49, fg, "center", 800, true);
	rect(c, 51, 962, 591, 4, fg);
	circle(c, 72 + (phase % 1) * 554, 964, 23, fg);
	caption(
		c,
		[
			"Cut one second into 24 frames.",
			"Now give it 30 frames.",
			"Double that count to 60.",
			"This film plays at 30 fps.",
		][b],
		t,
		fg,
		paper,
	);
}

function wave(c, t, b) {
	const paper = "#f5f6ef",
		violet = "#5136cc",
		slate = "#1f2c39";
	rect(c, 0, 0, 720, 1280, paper);
	header(c, "06", "SOUND LAB", t, slate);
	txt(c, ["A single key", "An octave up", "Higher again", "Back to A"][b], 42, 190, 75, slate);
	tag(c, "SINE WAVE   /   10 MILLISECONDS", 48, 270, violet);
	const hz = [220, 440, 880, 440][b];
	rect(c, 43, 330, 607, 340, slate, 20);
	for (let i = 1; i < 10; i++) {
		rect(c, 46 + i * 60, 340, 1, 320, "#415064");
	}
	for (let i = 1; i < 6; i++) {
		rect(c, 50, 335 + i * 54, 592, 1, "#415064");
	}
	const coords = [];
	for (let i = 0; i <= 590; i++) {
		coords.push([52 + i, 497 - 115 * sin(tau * ((hz * 0.01 * i) / 590 - t * 0.4))]);
	}
	path(c, coords, mint, 5);
	circle(c, ...coords[floor(((t % 3) * 590) / 3)], 10, cream);
	txt(c, hz + " Hz", 44, 748, 86, violet);
	const key = [0, 2, 4, 2][b];
	for (let i = 0; i < 5; i++) {
		const dy = i === key ? 10 : 0;
		rect(c, 46 + 121 * i, 830, 110, 142, slate, 12);
		rect(c, 46 + 121 * i, 818 + dy, 110, 140, i === key ? violet : "#e2e4dc", 12);
		txt(
			c,
			["A3", "B3", "A4", "B4", "A5"][i],
			102 + 121 * i,
			900 + dy,
			35,
			i === key ? cream : slate,
			"center",
		);
	}
	caption(
		c,
		[
			"A3 vibrates 220 times a second.",
			"Double the frequency for A4.",
			"Double it again for A5.",
			"Each octave doubles frequency.",
		][b],
		t,
		slate,
		cream,
	);
}

export const films = [
	{ id: "metro", title: "The night line", style: "3D route", draw: city, root: 50 },
	{ id: "data", title: "Ten Shorts", style: "Data story", draw: charts, root: 55 },
	{ id: "reef", title: "Into the blue", style: "Pixel story", draw: dive, root: 48 },
	{ id: "engine", title: "Four strokes", style: "Mechanical cutaway", draw: engine, root: 43 },
	{ id: "type", title: "One second", style: "Kinetic type", draw: poster, root: 53 },
	{ id: "sound", title: "A single key", style: "Signal diagram", draw: wave, root: 57 },
];
export function paint(canvas, film, n) {
	if (!Number.isInteger(n) || n < 0 || n >= frames) {
		throw new RangeError("Invalid frame");
	}
	const c = canvas.getContext("2d");
	c.save();
	c.scale(canvas.width / 720, canvas.height / 1280);
	c.lineJoin = "round";
	c.lineCap = "round";
	film.draw(c, n / fps, floor(n / (3 * fps)));
	c.restore();
}
export const sampleRate = 48_000;
export function score(film) {
	const data = new Float32Array(sampleRate * seconds);
	function note(at, midi, level, length, fall, drum = false) {
		const f = 440 * 2 ** ((midi - 69) / 12);
		const start = round(at * sampleRate),
			len = min(data.length - start, round(length * sampleRate));
		for (let i = 0; i < len; i++) {
			const t = i / sampleRate;
			const phase = tau * (f * t + (drum ? 3 * (1 - Math.exp(-45 * t)) : 0));
			data[start + i] +=
				level * sin(phase) * min(1, t * 120, (len - i) / 800) * Math.exp(-t * fall);
		}
	}
	const style = films.indexOf(film);
	for (let j = 0; j < 4; j++) {
		if (film.id === "sound") {
			note(j * 3, [57, 69, 81, 69][j], 0.29, 2.95, 0.36);
			continue;
		}
		const root = film.root + [0, 5, -2, 0][j];
		for (let k = 0; k < 6; k++) {
			const start = j * 3 + k * 0.5;
			if (k % 2 === 0) {
				note(start, root - 12, 0.26, 0.95, 2.7);
			}
			note(start, 31, 0.32, 0.22, 14, true);
			const scale = [0, 3, 7, 10, 12, 15, 19];
			const midi = root + scale[(k * (style + 1) + j) % 7];
			note(start + 0.125, midi, 0.16, 0.53, 5);
			note(start + 0.25, midi + 12, 0.075, 0.33, 9);
			if (film.id === "engine") {
				note(start + 0.375, 20, 0.17, 0.1, 18, true);
			}
		}
	}
	return data;
}
