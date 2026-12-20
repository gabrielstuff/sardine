import { defineHandler } from "nuxt/server";
import { librarySettings } from "../../../../lab/domain/library.mjs";

export default defineHandler(
	() =>
		new Response(
			`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacy policy · Sardine Studio</title>
<style>body{color:#efefef;background:#171719;font:1rem/1.6 system-ui;margin:0 auto;padding:2rem 1.25rem 5rem;max-width:42rem}a{color:#ff915d}h1,h2{line-height:1.15;margin:1.5em 0 .6em}p{color:#c9c9cc}</style>
</head><body><main>
<a href="/">← Sardine Studio</a>
<h1>Privacy policy</h1>
<p>Studio edits and exports video in your browser. You can use the editor without signing in. Your source files stay on your device until you choose to save a snapshot.</p>
<h2>Google sign-in</h2>
<p>Studio requests your Google account identifier and verified email to identify your library and show the signed-in address. Studio keeps these in a sealed, HTTP-only session cookie for up to one day. It does not retain Google access tokens or request access to your Drive or Google Photos.</p>
<p>Cloudflare hosts this installation. D1 stores a hash of the Google identifier with each snapshot's ID, expiry and storage reservation. Studio uses this information to restrict access and manage storage. The operator and Cloudflare process this data to provide the service. Studio does not sell Google data or use it for advertising.</p>
<h2>Photos, projects and videos</h2>
<p>Save snapshot sends the project, filenames, resized photos and optional MP4 to private Cloudflare R2 storage. Only your account can open your personal library in Studio. The operator library is separate. Anyone with a video link you create can view and download that MP4 for up to ${librarySettings.shareHours} hours. Revoke link stops future access. Downloaded copies remain.</p>
<h2>Deletion and control</h2>
<p>Snapshots expire after the period you select, normally ${librarySettings.defaultDays} days. Use the trash button and confirm deletion to remove a snapshot, its media and its D1 record sooner. Delete all personal snapshots to remove the library index for your account. Interrupted uploads expire after ${librarySettings.uploadMinutes} minutes. Storage cleanup can retry after errors.</p>
<p>Sign out in Library to clear this browser's session. Close the editor to clear the current edit. You can also <a href="https://myaccount.google.com/connections">remove Google authorization</a>. For data requests, contact the support address shown on this installation's Google consent screen.</p>
</main></body></html>`,
			{
				headers: {
					"content-type": "text/html; charset=utf-8",
					"content-security-policy":
						"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
				},
			},
		),
);
