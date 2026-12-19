import { coastPalette } from "./coast.mjs";
import settings from "../../sardine.config.json" with { type: "json" };
export const studio = settings.studio;
export const { framesPerSecond: fps, audioSampleRate: sampleRate } = settings.media;
export function dimensions(aspect, uhd = false) {
	if (!Object.hasOwn(studio.formats, aspect)) {
		throw Error("Choose a supported aspect ratio.");
	}
	const [w, h] = studio.formats[aspect],
		factor = uhd ? 2 : 1;
	return { width: w * factor, height: h * factor };
}
export function closestAspect(width, height) {
	const difference = (key) => {
		const [w, h] = studio.formats[key];
		return Math.abs(Math.log(width / height / (w / h)));
	};
	return Object.keys(studio.formats).reduce((best, aspect) => {
		return difference(aspect) < difference(best) ? aspect : best;
	});
}
export function pixelGrid(width, height) {
	let scale = Math.max(1, Math.round(Math.min(width, height) / 270));
	while (width % scale || height % scale) {
		scale--;
	}
	return { width: width / scale, height: height / scale, scale };
}
const themes = {
	sea: coastPalette,
	mountain: ["#1a3b3d", "#fff1d2", "#ef914c"],
	city: ["#202744", "#f6efdb", "#ed7966"],
	type: ["#151c31", "#fff1cd", "#fd6038"],
	rotary: ["#141832", "#fff1d2", "#ffda70"],
};
function illustration(text) {
	if (/rotatif|rotary|wankel/i.test(text)) {
		return "rotary";
	}
	if (/city|night|neon|ville|nuit|tokyo|paris|japon|japan|urban/i.test(text)) {
		return "city";
	}
	if (
		/montagn|alpes|island|iceland|voyage|travel|mountain|summit|randonn|alpine|trail|hike/i.test(
			text,
		)
	) {
		return "mountain";
	}
	if (
		/ocean|mer\b|wave|vague|beach|bateau|marin|sea\b|sunset|plage|surf|coucher de soleil|coast/i.test(
			text,
		)
	) {
		return "sea";
	}
	return "type";
}
function captions(brief) {
	const lines = brief
		.replace(
			/^(?:(?:fais|cree|réalise|crée)(?:-moi)? (?:une? )?(?:vidéo|film|clip|montage)(?: de \d+ (?:s|secondes))? (?:sur |de )?|(?:make|create) (?:me )?(?:a )?(?:short )?(?:film|video|montage) (?:of |about )?)/iu,
			"",
		)
		.split(/[\n|;]+|(?<=[.!?])\s+/u)
		.map((line) => line.trim())
		.filter(Boolean);
	return lines.flatMap((line) => {
		const parts = [];
		for (const word of line.split(/\s+/u)) {
			const last = parts.at(-1);
			if (last && last.length + word.length < 65) {
				parts[parts.length - 1] += " " + word;
			} else {
				for (const piece of word.match(/.{1,60}/gu) ?? []) {
					parts.push(piece);
				}
			}
		}
		return parts;
	});
}
export function draftFilm({
	brief = "",
	photoCount = 0,
	seconds = studio.defaultSeconds,
	look = studio.defaultLook,
	aspect = studio.defaultAspect,
	uhd = false,
	reference = null,
}) {
	brief = brief.trim();
	if (!brief && !photoCount && !reference) {
		throw Error("Describe your film or add photos.");
	}
	if (
		!studio.looks.includes(look) ||
		!Number.isFinite(seconds) ||
		seconds < 1 ||
		seconds > studio.maxSeconds ||
		!Number.isInteger(photoCount) ||
		photoCount < 0 ||
		photoCount > studio.maxPhotos
	) {
		throw Error("Check the style, length and photo count.");
	}
	const total = Math.round((reference?.duration ?? seconds) * fps);
	const lines = captions(brief);
	const subject = illustration(brief);
	const preference = look === "auto" ? (reference?.look ?? look) : look;
	const style =
		preference !== "auto"
			? preference
			: /pixel|8.?bit/i.test(brief) || subject === "rotary"
				? "pixel"
				: photoCount > 1 || /collage|album/i.test(brief)
					? "collage"
					: subject === "type" && !photoCount && lines.length
						? "type"
						: "cinema";
	const capacity = Math.max(
		1,
		Math.min(settings.agent.maxShots, Math.floor(total / (studio.minShotSeconds * fps))),
	);
	const count = Math.min(
		capacity,
		Math.max(photoCount, lines.length, Math.round(total / fps / 3), 1),
	);
	const marks =
		reference?.cuts ?? Array.from({ length: count - 1 }, (_, i) => ((i + 1) * total) / fps / count);
	const bounds = [0, ...marks.map((t) => Math.round(t * fps)), total];
	if (
		!Number.isInteger(total) ||
		total < fps ||
		total > fps * studio.maxSeconds ||
		bounds.length - 1 > settings.agent.maxShots ||
		bounds.some(
			(v, i) =>
				!Number.isFinite(v) ||
				(i > 0 && v - bounds[i - 1] < Math.floor(studio.minShotSeconds * fps)),
		)
	) {
		throw Error("Check reference duration and cut positions.");
	}
	if (photoCount > bounds.length - 1) {
		throw Error(
			reference
				? "More photos than shots. Remove photos or remove the reference."
				: "Allow at least " + photoCount * studio.minShotSeconds + " seconds for all photos.",
		);
	}
	if (lines.length > bounds.length - 1) {
		throw Error("Too many lines for these cuts. Use fewer lines or a longer film.");
	}
	const french = /\b(le|la|en|sur|un|une|les|des|du|de|au|dans|moteur|islande)\b|[éèàçîô]/iu.test(
		brief,
	);
	if (!photoCount && lines.length === 1 && subject !== "rotary") {
		const phrases = {
			sea: french
				? ["La mer se retire", "La lumière reste", "Puis la nuit tombe"]
				: ["The tide pulls back", "The light lingers", "Under the stars"],
			mountain: french
				? ["La route grimpe", "Un dernier virage", "Et tout s’ouvre"]
				: ["The road climbs", "One last turn", "The view opens up"],
			city: french
				? ["Les fenêtres s’allument", "La ville change de rythme", "Jusqu’à l’aube"]
				: ["Windows light up", "The city changes pace", "Until dawn"],
			type: [],
		};
		lines.push(...phrases[subject].slice(0, bounds.length - 2));
	}
	const title = lines[0] ?? (photoCount ? "Photo album" : "Motion study");
	if (!photoCount && lines.length === 1 && subject === "type") {
		const words = title.split(/\s+/u);
		const groups = Math.min(words.length, bounds.length - 1);
		lines.length = 0;
		for (let i = 1; i <= groups; i++) {
			lines.push(words.slice(0, Math.ceil((words.length * i) / groups)).join(" "));
		}
	}
	const sampleScenes = ["sea", "mountain", "city"];
	return {
		title,
		...dimensions(aspect, uhd),
		fps,
		music: 0.38,
		shots: bounds.slice(1).map((end, i) => {
			const text = lines[i] ?? (photoCount ? "" : lines.length ? lines[i % lines.length] : "");
			const scene = illustration(text);
			const topic =
				!lines.length && !photoCount
					? sampleScenes[i % sampleScenes.length]
					: scene === "type"
						? subject
						: scene;
			const [base, paper, accent] = themes[topic];
			const palette = reference?.palette ?? [base, paper, accent];
			return {
				id: "scene-" + (i + 1),
				seconds: (end - bounds[i]) / fps,
				studio: {
					text: text || (!photoCount && !lines.length ? String(i + 1).padStart(2, "0") : ""),
					topic,
					style,
					palette,
					order: i,
					count: bounds.length - 1,
					language: french ? "fr" : "en",
					startFrame: bounds[i],
					motion: reference?.motion ?? 0.48,
					cut:
						reference?.transition ??
						(style === "collage" ? "slide" : style === "cinema" ? "fade" : "cut"),
				},
			};
		}),
	};
}
export function frameAt(movie, frame) {
	let start = 0;
	for (const shot of movie.shots) {
		const frames = Math.round(shot.seconds * movie.fps);
		if (frame < start + frames) {
			return { shot, index: frame - start, frames };
		}
		start += frames;
	}
	throw Error("Frame outside film");
}
