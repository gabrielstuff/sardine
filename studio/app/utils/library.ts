import type { Photo, Progress, Project, Snapshot } from "../types";
import { responses } from "./library-responses";
import type { Account } from "./library-responses";
import {
	accountItems,
	googleLogout,
	accessItems,
	libraryOrigin,
	librarySettings,
} from "@lab/domain/library.mjs";
import { readProject } from "@lab/domain/project.mjs";

interface SaveOptions {
	name: string;
	days: number;
	project: Project;
	photos: Array<Photo>;
	videoUrl?: string;
}
export type LibraryClient = ReturnType<typeof libraryClient>;

export { librarySettings };

// Upload only the decoded Studio pixels. Keep the original file and EXIF local.
async function photoBlob(bitmap: ImageBitmap) {
	const canvas = document.createElement("canvas");
	canvas.width = bitmap.width;
	canvas.height = bitmap.height;
	const context = canvas.getContext("2d");
	if (!context) {
		throw new Error("Cannot prepare the photo. Retry.");
	}
	context.drawImage(bitmap, 0, 0);
	for (const quality of [0.94, 0.82, 0.68]) {
		const blob = await new Promise<Blob | null>((resolve) => {
			canvas.toBlob(resolve, "image/webp", quality);
		});
		if (blob && blob.size <= librarySettings.maxPhotoBytes) {
			return blob;
		}
	}
	throw new Error("Use a smaller photo for this snapshot.");
}

export const signInRequired = new Error("Sign in to access the library.");

export function connectSignedLibrary(personal: boolean) {
	return libraryClient(window.location.origin, personal ? accountItems : accessItems);
}
export async function signOut() {
	const response = await fetch(googleLogout, {
		method: "POST",
		headers: { "X-Sardine-Library": "1" },
		redirect: "error",
		credentials: "same-origin",
	});
	if (!response.ok) {
		throw new Error("Could not sign out. Retry.");
	}
}

export function connectLibrary(code: string) {
	const parts = /^(\S+) (studio\.\d{13}\.[A-Za-z0-9+/]{43}=)$/.exec(code.trim());
	if (!parts?.[1] || !parts[2]) {
		throw new Error("Paste the complete Studio code from the Sardine CLI.");
	}
	const origin = libraryOrigin(parts[1]);
	return libraryClient(origin, origin + "/library", parts[2]);
}

function libraryClient(origin: string, base: string, token?: string) {
	const access = !token;
	let account: Account | undefined;
	const headers: Record<string, string> = access
		? { "X-Sardine-Library": "1" }
		: { Authorization: "Bearer " + token };
	async function request(path: string, method = "GET", body?: BodyInit) {
		const response = await fetch(base + path, {
			method,
			body,
			credentials: access ? "same-origin" : "omit",
			redirect: access ? "manual" : "error",
			cache: "no-store",
			headers,
			signal: AbortSignal.timeout(120_000),
		});
		const unauthorized = response.type === "opaqueredirect" || [401, 403].includes(response.status);
		if (access && unauthorized) {
			throw signInRequired;
		}
		if (!response.ok) {
			const message = await response.text();
			throw new Error(message.slice(0, 180) || "Library error " + response.status);
		}
		return response;
	}
	async function json<T>(
		schema: { safeParse(input: unknown): { success: true; data: T } | { success: false } },
		...args: Parameters<typeof request>
	) {
		const response = await request(...args);
		const value: unknown = await response.json();
		const result = schema.safeParse(value);
		if (!result.success) {
			throw new Error("Invalid library response. Refresh Studio and retry.");
		}
		return result.data;
	}
	const remove = async (id: string) => {
		await request("/" + id, "DELETE");
	};
	return {
		origin,
		access,
		get email() {
			return account?.email;
		},
		async list(cursor?: string) {
			const page = await json(
				responses.page,
				cursor ? "?cursor=" + encodeURIComponent(cursor) : "",
			);
			if (base === accountItems) {
				if (!page.account?.login) {
					throw signInRequired;
				}
				account = page.account;
				headers["X-Sardine-Login"] = account.login;
			}
			return page;
		},
		remove,
		async save({ name, days, project, photos, videoUrl }: SaveOptions, progress: Progress) {
			const video = videoUrl ? await (await fetch(videoUrl)).blob() : null;
			if (video && video.size > librarySettings.maxVideoBytes) {
				throw new Error(
					"This MP4 exceeds " +
						librarySettings.maxVideoBytes / 1e6 +
						" MB. Select Edit to save the project without video.",
				);
			}
			const { id } = await json(
				responses.reservation,
				"",
				"POST",
				JSON.stringify({ name, days, project, video: Boolean(video) }),
			);
			try {
				for (const [index, photo] of photos.entries()) {
					progress("Saving photo " + (index + 1) + " of " + photos.length + "…");
					await request("/" + id + "/" + index, "PUT", await photoBlob(photo.bitmap));
				}
				if (video) {
					progress("Saving MP4…");
					await request("/" + id + "/video", "PUT", video);
				}
			} catch (error) {
				// Interrupted reservations also expire on the server.
				await remove(id).catch(() => {});
				throw error;
			}
			return json(responses.item, "/" + id + "/commit", "POST");
		},
		async open(id: string, progress: Progress): Promise<Snapshot> {
			const project: Project = readProject((await json(responses.snapshot, "/" + id)).project);
			const files = [];
			for (const [index, name] of project.photos.entries()) {
				progress("Loading photo " + (index + 1) + " of " + project.photoCount + "…");
				const blob = await (await request("/" + id + "/" + index)).blob();
				files.push(new File([blob], name, { type: blob.type }));
			}
			return { project, files };
		},
		async video(id: string) {
			return (await request("/" + id + "/video")).blob();
		},
		share: (id: string) => json(responses.share, "/" + id + "/share", "POST"),
		async revoke(id: string) {
			await request("/" + id + "/share", "DELETE");
		},
	};
}
