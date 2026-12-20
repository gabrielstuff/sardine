<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref, shallowRef, watch } from "vue";
import { isInput } from "../utils/file-input";
import type { LibraryItem, Photo, Progress, Project, ShareLink, Snapshot } from "../types";
import { useStudioLocation } from "../composables/useStudioLocation";
import { errorMessage } from "@lab/domain/errors.ts";
import {
	connectSignedLibrary,
	signOut,
	connectLibrary,
	librarySettings,
	signInRequired,
} from "../utils/library";
import type { LibraryClient } from "../utils/library";
import { accessPath, googleLogin } from "@lab/domain/library.ts";
import { readProject } from "@lab/domain/project.ts";

const props = defineProps<{
	open: boolean;
	editor: "empty" | "editing" | "busy";
	title?: string;
	project: Project;
	photos: Array<Photo>;
	videoUrl?: string;
	restore: (snapshot: Snapshot, progress: Progress) => Promise<void>;
}>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();
const { source, origin, query, accessEnabled, accountsEnabled } = useStudioLocation();
const setupGuide =
	source.replace(/\/tree\/[^/]+$/, "") +
	"/blob/main/agent/README.md#use-your-own-cloudflare-account";
const bothLibraries = accessEnabled && accountsEnabled;
const personal = ref(accountsEnabled && (!accessEnabled || query.get("library") !== "operator"));
const manual = ref(!accessEnabled && !accountsEnabled);
function switchLibrary(google: boolean) {
	disconnect();
	manual.value = false;
	personal.value = google;
	void listSnapshots();
}
function endSession() {
	return run("Signing out…", async () => {
		await signOut();
		disconnect();
		return "Signed out. The current edit stays on this device.";
	});
}
const waitingForLogin = ref(false);
const command = "npx --offline sardine library --studio " + origin;
const library = shallowRef<LibraryClient | null>(null);
const code = ref("");
const name = ref("");
const days = ref(librarySettings.defaultDays);
const items = ref<Array<LibraryItem>>([]);
const cursor = ref<string>();
const preview = shallowRef<{ id: string; url: string } | null>(null);
const links = reactive(new Map<string, ShareLink>());
const confirmDelete = ref<string | null>(null);
const busy = ref(false);
const status = ref("");
const error = ref("");
const timestamp = new Intl.DateTimeFormat("en-GB", {
	timeZone: "UTC",
	timeZoneName: "short",
	month: "short",
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
});

function photoLabel(count: number) {
	return count + (count === 1 ? " photo" : " photos");
}
function clearPreview() {
	if (preview.value) {
		URL.revokeObjectURL(preview.value.url);
		preview.value = null;
	}
}
onUnmounted(clearPreview);
function checkLogin() {
	if (document.hidden || busy.value) {
		return;
	}
	if (waitingForLogin.value && props.open) {
		waitingForLogin.value = false;
		void listSnapshots();
	}
}
onMounted(() => {
	window.addEventListener("focus", checkLogin);
	document.addEventListener("visibilitychange", checkLogin);
});
onUnmounted(() => {
	window.removeEventListener("focus", checkLogin);
	document.removeEventListener("visibilitychange", checkLogin);
});
function resetPanel() {
	clearPreview();
	confirmDelete.value = null;
	code.value = "";
	status.value = "";
	error.value = "";
}
watch(
	() => props.open,
	(open) => {
		if (open) {
			name.value = props.title?.slice(0, librarySettings.maxNameLength) ?? "";
			if (!manual.value) {
				void listSnapshots();
			}
		} else {
			waitingForLogin.value = false;
			resetPanel();
		}
	},
	{ immediate: true },
);
function progress(message: string) {
	status.value = message;
}
function loginRequired() {
	disconnect();
	if (query.get("login") === "failed") {
		error.value = "Google sign-in did not finish. Please try again.";
		query.delete("login");
	}
}
function connectedLibrary() {
	if (!library.value) {
		throw signInRequired;
	}
	return library.value;
}
async function run(message: string, task: () => Promise<string | void>) {
	if (busy.value) {
		return;
	}
	busy.value = true;
	confirmDelete.value = null;
	error.value = "";
	progress(message);
	try {
		status.value = (await task()) || "";
	} catch (error_) {
		if (error_ === signInRequired) {
			return loginRequired();
		}
		status.value = "";
		error.value = errorMessage(error_);
	} finally {
		busy.value = false;
	}
}
function selectText(event: Event) {
	if (isInput(event.target)) {
		event.target.select();
	}
}
function copy(text?: string) {
	if (!text) {
		return;
	}
	return run("Copying…", async () => {
		try {
			await navigator.clipboard.writeText(text);
			return "Copied to clipboard.";
		} catch {
			return "Select the text and copy it manually.";
		}
	});
}
function listSnapshots(after?: string) {
	return run("Loading snapshots…", async () => {
		const input = code.value.trim();
		code.value = "";
		const client =
			library.value ??
			(manual.value ? connectLibrary(input) : connectSignedLibrary(personal.value));
		const page = await client.list(after);
		library.value = client;
		if (!after) {
			clearPreview();
		}
		for (const item of page.items) {
			if (links.get(item.id)?.expiresAt !== item.sharedUntil) {
				links.delete(item.id);
			}
		}
		items.value = after ? [...items.value, ...page.items] : page.items;
		cursor.value = page.cursor;
	});
}
function disconnect() {
	waitingForLogin.value = false;
	resetPanel();
	links.clear();
	library.value = null;
	items.value = [];
	cursor.value = undefined;
}
function saveSnapshot() {
	return run("Preparing snapshot…", async () => {
		const item = await connectedLibrary().save(
			{
				name: name.value.trim(),
				days: days.value,
				project: readProject(props.project),
				photos: props.photos,
				videoUrl: props.videoUrl,
			},
			progress,
		);
		items.value.unshift(item);
		return "Snapshot saved.";
	});
}
function openSnapshot(id: string) {
	return run("Opening project…", async () => {
		const snapshot = await connectedLibrary().open(id, progress);
		await props.restore(snapshot, progress);
		emit("update:open", false);
	});
}
function previewVideo(id: string) {
	return run("Loading video…", async () => {
		clearPreview();
		const blob = await connectedLibrary().video(id);
		preview.value = { id, url: URL.createObjectURL(blob) };
	});
}
function share(item: LibraryItem) {
	return run("Creating link…", async () => {
		const { url, expiresAt } = await connectedLibrary().share(item.id);
		item.sharedUntil = expiresAt;
		links.set(item.id, { url, expiresAt });
	});
}
function revoke(item: LibraryItem) {
	return run("Revoking link…", async () => {
		await connectedLibrary().revoke(item.id);
		links.delete(item.id);
		item.sharedUntil = undefined;
		return "Link revoked.";
	});
}
function remove(id: string) {
	return run("Deleting snapshot…", async () => {
		await connectedLibrary().remove(id);
		if (preview.value?.id === id) {
			clearPreview();
		}
		links.delete(id);
		items.value = items.value.filter((item) => item.id !== id);
		return "Snapshot deleted.";
	});
}
</script>

<template>
	<USlideover
		title="Media library"
		:open="open"
		:close="!busy"
		:dismissible="!busy"
		@update:open="emit('update:open', $event)"
	>
		<UButton
			id="library"
			aria-label="Media library"
			title="Media library"
			color="neutral"
			variant="ghost"
			icon="i-lucide-library"
			:disabled="editor === 'busy'"
			><span class="library-label">Library</span></UButton
		>
		<template #body>
			<section v-if="!library && !manual" class="library-stack">
				<h3>{{ personal ? "Your private library" : "Operator library" }}</h3>
				<p>
					{{
						personal
							? "Only your Google account can open your saved projects. Share videos with a link when you choose."
							: "Open the shared library of the private agent."
					}}
					Editing and exporting on this device stay free.
				</p>
				<UButton
					id="library-sign-in"
					:href="personal ? googleLogin : accessPath"
					external
					:target="editor === 'editing' ? '_blank' : '_self'"
					rel="noopener"
					icon="i-lucide-lock-keyhole"
					:disabled="busy"
					@click="waitingForLogin = editor === 'editing'"
					>{{ personal ? "Sign in with Google" : "Sign in with Cloudflare" }}</UButton
				>
				<p v-if="editor === 'editing'">
					Return to this tab after sign-in to keep editing your project.
				</p>
				<a v-if="personal" href="/privacy" class="underline" target="_blank" rel="noopener"
					>Privacy and storage</a
				>
				<UButton
					v-if="bothLibraries"
					color="neutral"
					variant="outline"
					:disabled="busy"
					@click="switchLibrary(!personal)"
					>{{ personal ? "Open operator library" : "Back to my library" }}</UButton
				>
				<UButton
					id="library-use-code"
					color="neutral"
					variant="link"
					:disabled="busy"
					@click="
						manual = true;
						waitingForLogin = false;
					"
					>Use a library code</UButton
				>
			</section>
			<form
				v-else-if="!library"
				class="library-stack"
				@submit.prevent="code.trim() && listSnapshots()"
			>
				<UButton
					v-if="accessEnabled || accountsEnabled"
					type="button"
					color="neutral"
					variant="link"
					:disabled="busy"
					@click="
						manual = false;
						listSnapshots();
					"
					>Back to sign-in</UButton
				>
				<h3>Connect your Cloudflare R2 library</h3>
				<p>
					Studio works locally for free. To save across devices,
					<a :href="setupGuide" target="_blank" rel="noopener" class="underline"
						>set up a private agent</a
					>
					with Workers Paid and R2.
				</p>
				<div class="library-card library-stack">
					<strong>Run in your Sardine project folder</strong>
					<code>{{ command }}</code>
					<UButton
						type="button"
						color="neutral"
						variant="outline"
						icon="i-lucide-copy"
						:disabled="busy"
						@click="copy(command)"
						>Copy command</UButton
					>
				</div>
				<label for="library-code">Library code</label>
				<input
					id="library-code"
					v-model="code"
					type="password"
					autocomplete="off"
					:spellcheck="false"
					:disabled="busy"
					placeholder="Paste the code from your terminal"
				/>
				<p>
					Use a temporary code, never the agent token. It grants access to all snapshots, including
					sharing and deletion, for {{ librarySettings.sessionMinutes }} minutes.
				</p>
				<UButton
					id="library-connect"
					icon="i-lucide-plug"
					:disabled="busy || !code.trim()"
					type="submit"
					>Connect</UButton
				>
			</form>
			<section v-else class="library-stack">
				<div class="library-row">
					<UIcon name="i-lucide-cloud-check" class="text-primary" />
					<p class="flex-1">
						{{ library.email || (library.access ? "Operator library" : library.origin) }}
					</p>
					<UButton
						v-if="!library.access"
						id="library-disconnect"
						color="neutral"
						variant="ghost"
						size="sm"
						:disabled="busy"
						@click="disconnect"
						>Disconnect</UButton
					>
					<UButton
						v-else-if="library.email"
						id="google-sign-out"
						color="neutral"
						variant="outline"
						size="sm"
						:disabled="busy"
						@click="endSession"
						>Sign out</UButton
					>
					<details v-else>
						<summary class="cursor-pointer">Sign out</summary>
						<p>This signs you out of all apps in this Access team.</p>
						<UButton
							id="library-sign-out"
							href="/cdn-cgi/access/logout"
							external
							target="_blank"
							rel="noopener"
							color="neutral"
							variant="outline"
							:disabled="busy"
							@click="disconnect"
							>Sign out of all apps</UButton
						>
					</details>
				</div>
				<UButton
					v-if="library.access && bothLibraries"
					color="neutral"
					variant="link"
					:disabled="busy"
					@click="switchLibrary(!personal)"
					>{{ personal ? "Open operator library" : "Back to my library" }}</UButton
				>
				<form class="library-card library-stack" @submit.prevent="saveSnapshot">
					<h3>Save a snapshot</h3>
					<div class="library-fields">
						<label
							>Project name
							<input
								id="library-name"
								v-model="name"
								required
								:maxlength="librarySettings.maxNameLength"
								:disabled="busy"
							/>
						</label>
						<label
							>Keep (days)
							<input
								id="library-days"
								v-model.number="days"
								type="number"
								min="1"
								:max="librarySettings.maxDays"
								required
								:disabled="busy"
							/>
						</label>
					</div>
					<p v-if="title">
						Saving uploads the project{{
							photos.length ? " and copies of " + photoLabel(photos.length) : ""
						}}
						to this library.
						<template v-if="videoUrl">It also uploads the exported MP4.</template>
						<template v-else>Export first to include a video.</template>
					</p>
					<p v-else>Fix your project before saving.</p>
					<UButton
						id="library-save"
						type="submit"
						icon="i-lucide-cloud-upload"
						:disabled="busy || !title || !name.trim()"
						>Save snapshot</UButton
					>
				</form>

				<div class="library-row mt-2">
					<h3 class="flex-1">Snapshots</h3>
					<ToolButton
						id="library-refresh"
						text="Refresh snapshots"
						icon="i-lucide-refresh-cw"
						:disabled="busy"
						@click="listSnapshots()"
					/>
				</div>
				<p v-if="items.length">Opening a snapshot replaces the current project.</p>
				<p v-else>Your saved projects will appear here.</p>
				<ul v-if="items.length" id="library-list" class="library-stack">
					<li
						v-for="item in items"
						:key="item.id"
						:data-snapshot="item.id"
						class="library-stack library-card"
					>
						<div class="library-row">
							<strong class="flex-1">{{ item.name }}</strong>
							<ToolButton
								data-action="delete"
								:text="'Delete ' + item.name"
								icon="i-lucide-trash-2"
								:disabled="busy"
								@click="confirmDelete = item.id"
							/>
						</div>
						<p>
							{{ item.aspect }} · {{ item.seconds }} s · {{ photoLabel(item.photoCount)
							}}{{ item.video ? " · MP4" : "" }}<br />
							{{ timestamp.format(item.createdAt) }} · Expires
							{{ timestamp.format(item.expiresAt) }}
						</p>
						<div v-if="confirmDelete === item.id" class="library-row">
							<p class="w-full">Permanently delete this snapshot and all its files?</p>
							<UButton data-action="confirm-delete" color="error" @click="remove(item.id)"
								>Delete snapshot</UButton
							>
							<UButton color="neutral" variant="ghost" @click="confirmDelete = null"
								>Cancel</UButton
							>
						</div>
						<div v-else class="library-row">
							<UButton
								data-action="open"
								color="neutral"
								variant="outline"
								:disabled="busy"
								@click="openSnapshot(item.id)"
								>Open</UButton
							>
							<template v-if="item.video">
								<UButton
									v-if="preview?.id === item.id"
									data-action="download"
									icon="i-lucide-download"
									color="neutral"
									variant="outline"
									:href="preview.url"
									:download="item.name + '.mp4'"
									external
									>MP4</UButton
								>
								<UButton
									v-else
									data-action="preview"
									icon="i-lucide-play"
									color="neutral"
									variant="outline"
									:disabled="busy"
									@click="previewVideo(item.id)"
									>Preview</UButton
								>
								<UButton
									v-if="item.sharedUntil && item.sharedUntil > Date.now()"
									data-action="revoke"
									color="neutral"
									variant="ghost"
									:disabled="busy"
									@click="revoke(item)"
									>Revoke link</UButton
								>
								<UButton
									v-else
									data-action="share"
									icon="i-lucide-link"
									variant="ghost"
									:disabled="busy"
									@click="share(item)"
									>Share MP4</UButton
								>
							</template>
						</div>
						<template v-if="item.video">
							<video
								v-if="preview?.id === item.id"
								controls
								playsinline
								:src="preview.url"
								:aria-label="item.name"
							/>
							<p v-if="item.sharedUntil && item.sharedUntil > Date.now()">
								Anyone with the link can watch until {{ timestamp.format(item.sharedUntil) }}.
							</p>
							<p v-else>
								Anyone with a share link can watch for up to {{ librarySettings.shareHours }} hours.
							</p>
							<div v-if="links.has(item.id)" class="library-row">
								<input
									data-action="share-url"
									class="flex-1"
									:value="links.get(item.id)?.url"
									readonly
									aria-label="Video link"
									@focus="selectText"
								/>
								<UButton
									data-action="copy"
									color="neutral"
									variant="outline"
									:disabled="busy"
									@click="copy(links.get(item.id)?.url)"
									>Copy link</UButton
								>
							</div>
						</template>
					</li>
				</ul>
				<UButton
					v-if="cursor"
					id="library-more"
					color="neutral"
					variant="outline"
					:disabled="busy"
					@click="listSnapshots(cursor)"
					>Load more</UButton
				>
			</section>
		</template>
		<template v-if="status || error" #footer>
			<p v-if="error" id="library-error" role="alert" class="text-error text-sm wrap-anywhere">
				{{ error }}
			</p>
			<p v-else id="library-status" role="status" class="library-row text-sm">
				<UIcon v-if="busy" name="i-lucide-loader-circle" class="animate-spin text-primary" />{{
					status
				}}
			</p>
		</template>
	</USlideover>
</template>

<style scoped>
.library-stack {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 12px;
	font-size: 14px;
	overflow-wrap: anywhere;
}
.library-stack > button {
	justify-self: start;
}
.library-card {
	padding: 14px;
	gap: 10px;
	border: 1px solid var(--line);
	border-radius: 12px;
	background: var(--field);
}
.library-stack p,
.library-stack code {
	color: var(--muted);
	font-size: 13px;
}
.library-stack code {
	color: var(--ui-text);
	user-select: all;
}
.library-stack h3,
.library-stack strong {
	font-size: 15px;
	font-weight: 600;
}
.library-row {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 6px;
}
.library-fields {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 92px;
	gap: 10px;
}
.library-fields input {
	margin-top: 6px;
}
.library-stack input {
	background: var(--canvas);
	border: 1px solid #39393e;
	border-radius: 8px;
	width: 100%;
	min-width: 0;
	padding: 8px 10px;
}
.library-stack video {
	width: 100%;
	max-height: 36dvh;
	background: black;
	border-radius: 8px;
}
</style>
