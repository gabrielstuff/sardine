import {
	accountItems,
	googleLogout,
	accessItems,
	libraryOrigin,
	librarySettings,
} from "@lab/domain/library.mjs";
import { readProject } from "@lab/domain/project.mjs";

export { librarySettings };

// Upload only the decoded Studio pixels. Keep the original file and EXIF local.
async function photoBlob(bitmap) {
	const canvas = document.createElement("canvas");
	canvas.width = bitmap.width;
	canvas.height = bitmap.height;
	canvas.getContext("2d").drawImage(bitmap, 0, 0);
	for (const quality of [0.94, 0.82, 0.68]) {
		const blob = await new Promise((resolve) => {
			canvas.toBlob(resolve, "image/webp", quality);
		});
		if (blob && blob.size <= librarySettings.maxPhotoBytes) {
			return blob;
		}
	}
	throw Error("Use a smaller photo for this snapshot.");
}

export const signInRequired = new Error("Sign in to access the library.");

export function connectSignedLibrary(personal) {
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
		throw Error("Could not sign out. Retry.");
	}
}

export function connectLibrary(code) {
	const parts = /^(\S+) (studio\.\d{13}\.[A-Za-z0-9+/]{43}=)$/.exec(code.trim());
	if (!parts) {
		throw Error("Paste the complete Studio code from the Sardine CLI.");
	}
	const origin = libraryOrigin(parts[1]);
	return libraryClient(origin, origin + "/library", parts[2]);
}

function libraryClient(origin, base, token) {
	const access = !token;
	let account;
	const headers = access ? { "X-Sardine-Library": "1" } : { Authorization: "Bearer " + token };
	async function request(path, method = "GET", body) {
		const response = await fetch(base + path, {
			method,
			body,
			credentials: access ? "same-origin" : "omit",
			redirect: access ? "manual" : "error",
			cache: "no-store",
			headers,
			signal: AbortSignal.timeout(120_000),
		});
		if (access && (response.type === "opaqueredirect" || [401, 403].includes(response.status))) {
			throw signInRequired;
		}
		if (!response.ok) {
			const message = await response.text();
			throw Error(message.slice(0, 180) || "Library error " + response.status);
		}
		return response;
	}
	const json = async (...args) => (await request(...args)).json();
	const remove = async (id) => {
		await request("/" + id, "DELETE");
	};
	return {
		origin,
		access,
		get email() {
			return account?.email;
		},
		async list(cursor) {
			const page = await json(cursor ? "?cursor=" + encodeURIComponent(cursor) : "");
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
		async save({ name, days, project, photos, videoUrl }, progress) {
			const video = videoUrl ? await (await fetch(videoUrl)).blob() : null;
			if (video && video.size > librarySettings.maxVideoBytes) {
				throw Error(
					"This MP4 exceeds " +
						librarySettings.maxVideoBytes / 1e6 +
						" MB. Select Edit to save the project without video.",
				);
			}
			const { id } = await json(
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
			return json("/" + id + "/commit", "POST");
		},
		async open(id, progress) {
			const project = readProject((await json("/" + id)).project);
			const files = [];
			for (const [index, name] of project.photos.entries()) {
				progress("Loading photo " + (index + 1) + " of " + project.photoCount + "…");
				const blob = await (await request("/" + id + "/" + index)).blob();
				files.push(new File([blob], name, { type: blob.type }));
			}
			return { project, files };
		},
		async video(id) {
			return (await request("/" + id + "/video")).blob();
		},
		share: (id) => json("/" + id + "/share", "POST"),
		async revoke(id) {
			await request("/" + id + "/share", "DELETE");
		},
	};
}
