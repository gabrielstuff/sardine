import { draftFilm, fps, studio, dimensions } from "../lab/domain/studio.mjs";
import { readProject } from "../lab/domain/project.mjs";
import { activeItem, fileKey, listItems, newItemId } from "./domain/library.mjs";
import { savePhoto } from "./domain/photos.mjs";
import { compose, timeline } from "./domain/composition.mjs";
import { getMovie, saveMovie, finalPath } from "./jobs.mjs";

// Photos are separate objects. Validate the rest of the recipe before copying any.
function studioMovie(project) {
	const recipe = draftFilm(project);
	if (!project.sound) {
		recipe.music = 0;
	}
	return compose(recipe);
}

export function projectFromAlbum(movie) {
	const { photoIds: ids, ...source } = compose(movie);
	const aspect = Object.keys(studio.formats).find((key) =>
		[false, true].some((uhd) => {
			const size = dimensions(key, uhd);
			return size.width === source.width && size.height === source.height;
		}),
	);
	if (!ids || !aspect || source.fps !== fps) {
		throw new Error("Use a Studio photo album with standard dimensions and frame rate.");
	}
	const first = source.shots[0].studio;
	const sequence = timeline(source);
	const seconds = sequence.at(-1).end / fps;
	const project = readProject({
		brief: source.shots
			.map((shot) => shot.studio.text)
			.join("\n")
			.trim(),
		seconds,
		aspect,
		uhd: source.width !== studio.formats[aspect][0],
		look: first.style,
		sound: Boolean(source.music),
		photos: ids.map((id, i) => String(i + 1).padStart(2, "0") + "-" + id.slice(0, 12)),
		photoCount: ids.length,
		reference: null,
	});

	// A reference locks the duration and gives all shots the same palette.
	// Prefer a normal Studio project when it recreates the exact cached movie.
	const original = JSON.stringify(source);
	if (JSON.stringify(studioMovie(project)) === original) {
		return project;
	}
	const timed = readProject({
		...project,
		reference: {
			aspect,
			duration: seconds,
			cuts: sequence.slice(1).map((shot) => shot.start / fps),
			palette: first.palette,
			motion: first.motion,
			transition: first.cut,
		},
	});
	if (JSON.stringify(studioMovie(timed)) !== original) {
		throw new Error(
			"Studio cannot preserve these edits. Use the original Studio shots and music, or mute the album.",
		);
	}
	return timed;
}

export function agentLibrary(bucket, store, itemFor) {
	return {
		list: (cursor) => listItems(bucket, cursor),
		async import(id) {
			const entry = await activeItem(bucket, id);
			if (!entry) {
				throw new Error("Library project unavailable or expired.");
			}
			const project = readProject(entry.project);
			const recipe = studioMovie(project);
			const ids = [];
			for (let i = 0; i < project.photoCount; i++) {
				const bytes = await store.read(fileKey(id, String(i)));
				const photo = await savePhoto(store, bytes);
				ids.push(photo.id);
			}
			if (ids.length) {
				recipe.photoIds = ids;
			}
			return saveMovie(store, recipe);
		},
		async save({ id, name, days }) {
			const movie = await getMovie(store, id);
			if (!movie.photoIds || !(await store.has(await finalPath(id)))) {
				throw new Error("Render this Studio photo album first.");
			}
			const project = projectFromAlbum(movie);
			const key = newItemId();
			return itemFor(key).publish(key, { name, days, project, video: true }, id, movie.photoIds);
		},
	};
}
