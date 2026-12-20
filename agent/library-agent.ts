import type { Project } from "../lab/domain/contracts.ts";
import type { SaveAlbum, Store } from "./backend.ts";
import type { LibraryItem } from "./library-item.ts";
import { draftFilm, fps, studio, dimensions, validAspect } from "../lab/domain/studio.ts";
import { readProject } from "../lab/domain/project.ts";
import { activeItem, fileKey, listItems, newItemId } from "./domain/library.ts";
import { savePhoto } from "./domain/photos.ts";
import { compose, timeline } from "./domain/composition.ts";
import { getMovie, saveMovie, finalPath } from "./jobs.ts";

// Photos are separate objects. Validate the rest of the recipe before copying any.
function studioMovie(project: Project) {
	const recipe = draftFilm(project);
	if (!project.sound) {
		recipe.music = 0;
	}
	return compose(recipe);
}

export function projectFromAlbum(movie: unknown) {
	const { photoIds: ids, ...source } = compose(movie);
	const aspect = Object.keys(studio.formats).find((key) =>
		[false, true].some((uhd) => {
			const size = dimensions(key, uhd);
			return size.width === source.width && size.height === source.height;
		}),
	);
	if (!ids || !validAspect(aspect) || source.fps !== fps) {
		throw new Error("Use a Studio photo album with standard dimensions and frame rate.");
	}
	const first = source.shots[0].studio;
	const sequence = timeline(source);
	const last = sequence.at(-1);
	if (!first || !last) {
		throw new Error("Empty photo album");
	}
	const seconds = last.end / fps;
	const project = readProject({
		brief: source.shots
			.map((shot) => shot.studio?.text ?? "")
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

export function agentLibrary(
	bucket: R2Bucket,
	store: Store,
	itemFor: (id: string) => Pick<LibraryItem, "publish">,
) {
	return {
		list: (cursor?: string) => listItems(bucket, cursor),
		async import(id: string) {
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
		async save({ id, name, days }: SaveAlbum) {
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
