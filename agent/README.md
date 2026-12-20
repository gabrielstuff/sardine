# Sardine for agents

Sardine uses [MCP standard input and output or Streamable HTTP](https://modelcontextprotocol.io/specification/latest/basic/transports). Choose one server for a project. Local rendering needs no Cloudflare account. A local ID refers to files under `~/.sardine` or `SARDINE_HOME`. A Cloudflare ID refers to that deployment's private R2 bucket. Keep the recipe, photos and narration for transfer between servers.

## First run

Run commands in the repository root with Node 26, FFmpeg, libx264 and ffprobe. No npm release is required.

```sh
npm ci
npx --offline sardine init --local
npx --offline sardine render examples/pulse.json --local --output pulse.mp4
```

Setup detects Codex and Claude Code, renders a nine-second sample through MCP, then links the skill and registers the server. It prefers Codex. Use `--claude` for Claude Code or `--no-register` to skip both changes. It preserves conflicting registrations and skills. Keep this checkout in place. Start a new agent session. To remove the Codex connection use `codex mcp remove sardine` and remove only the installed Sardine skill link.

For another client use `node` as the command with the absolute path to `agent/cli.mjs` and `mcp` as separate arguments. The process reserves standard output for MCP. Give the client a PATH that includes FFmpeg. For clients without MCP, run the CLI or import [client.mjs](client.mjs). CLI render uses local FFmpeg when available. Its automatic cloud fallback requires an endpoint, a bearer token and a positive `--max-usd` allowance. Specify `--local` to keep files on this device. Specify `--cloud` to choose remote processing.

## From a description or reference to a recipe

Send this example to `sardine_draft`. Pass the returned `recipe` to `sardine_validate` and `sardine_create`. Omit `reference` for automatic timing. Choose `aspect` to override the observed shape and `uhd: true` for twice the width and height.

```json
{
	"brief": "Une vague. Le soleil descend. La nuit.",
	"reference": {
		"duration": 6,
		"cuts": [1.5, 3.5],
		"palette": ["#1f251f", "#ebeeeb", "#f0aa84"],
		"aspect": "16:9",
		"transition": "cut",
		"motion": 0.15,
		"look": "cinema"
	}
}
```

The [Studio](../README.md#make-a-film-without-installing-anything) browser reads accessible video links or local files. For an MCP reference, supply observations. Choose `auto`, `cinema`, `collage`, `pixel` or `type`.

## Make a photo collage

Import each photo on the server that will render the film. The CLI uses local storage by default. For the private agent, add `--cloud` to each command. The agent stores the supplied bytes, including any embedded metadata. Remove sensitive metadata before uploading.

```sh
npx --offline sardine photo harbour.jpg
npx --offline sardine photo sunset.webp
```

Use up to 16 still JPEG, PNG or WebP files, each at most 3 MB and 2,560 pixels per edge. Replace both values in `photoIds` with the returned IDs, in order. Send this input to `sardine_draft`.

```json
{
	"photoIds": ["HARBOUR_ID", "SUNSET_ID"],
	"brief": "The harbour\nLast light",
	"look": "collage",
	"aspect": "9:16",
	"seconds": 6
}
```

Pass the returned recipe to `sardine_validate` and `sardine_create`. Use the movie ID for the storyboard and render. For a CLI export, save the inner recipe as `album.json` and run `npx --offline sardine render album.json --local --output album.mp4` on the same local installation.

## Make one cut

Start with the [example](../examples/pulse.json). Each shot has a unique ID and duration in seconds. Use a catalog animation with captions, or specify an original title, body, graphic and layers. Layer centers and sizes use fractions of the frame. Layer times are relative to the shot. The end time is exclusive. A shot rounds to a whole frame. The audio track uses one continuous sample clock. An optional MIDI note changes the score at each cut.

| MCP tool             | Input and result                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sardine_catalog`    | Read scene IDs, execution target and limits.                                                                                                                                          |
| `sardine_photo`      | Send one photo as raw `base64` without a data URL prefix. Returns `id`, `mimeType` and byte count. Prefer the CLI for large files.                                                    |
| `sardine_draft`      | Give a `brief`, ordered `photoIds` or a `reference`. Set `seconds`, `aspect`, `uhd` and `look` as needed. Returns a recipe without saving or rendering.                               |
| `sardine_validate`   | Check `recipe` before storing it. Get frame ranges and issues. Invalid structure returns a tool error.                                                                                |
| `sardine_create`     | Store `recipe` and get its immutable `id`.                                                                                                                                            |
| `sardine_get`        | Fetch the normalized recipe by `id`. Edit the full list and create again to reorder, add or delete shots.                                                                             |
| `sardine_preview`    | Supply `id` and zero-based `frame` for a JPEG.                                                                                                                                        |
| `sardine_storyboard` | Supply `id` for sample images in timeline order.                                                                                                                                      |
| `sardine_review`     | Inspect an `id` for contrast, bounds, reading pace, blank or still pictures and abrupt changes. Set `repair` to fix contrast and bounds in a copy. Inspect the returned image and ID. |
| `sardine_edit`       | Supply `id`, `shotId` and a `changes` object. Replace layers as a list.                                                                                                               |
| `sardine_compare`    | Supply `before` and `after` IDs. Compare paired midpoint frames and changed fields.                                                                                                   |
| `sardine_estimate`   | Count missing segments and frames by `id`. Read the projected compute cost.                                                                                                           |
| `sardine_render`     | Supply `id`, optional `parallelism` and a cloud allowance. Save the returned `jobId`.                                                                                                 |
| `sardine_status`     | Poll `jobId` until complete or failed. Check completed tasks, timestamps and the output path.                                                                                         |

Results use a JSON text block and, for image tools, a JPEG image block. Review samples can miss a single bad frame or a collision between layers. Inspect critical cuts and the exported MP4. The example uses original motion graphics. It has no dependency on a generative service. The [older clip importer](../README.md#reuse-encoded-shots) is a separate API.

To add speech, convert an authorized recording and store it on the target server. Add `--cloud` to the voice command for a remote project. Put the returned `voice` ID in the recipe. A long recording fails validation at creation. Use `music: 0` for narration alone.

```sh
ffmpeg -i narration.m4a -ar 48000 -ac 1 -c:a pcm_s16le narration.wav
npx --offline sardine voice narration.wav
```

## Compare percentages in a vertical video

Run `npx --offline sardine render examples/percentages.json --local --output comparison.mp4`. Edit the [example](../examples/percentages.json) or supply the same recipe to `sardine_create`. Set `percentages.layout` to `chart` for a cumulative comparison or `counter` to reveal individual digits. The counter shows question marks during a reveal so a paused frame cannot display a made-up percentage.

Use a 9:16 shot with two to five entries. Each entry supplies a label, an integer percentage between 0 and 100 and a start time in seconds. Start at zero. Allow at least one second per entry and for the optional end card. Provide the source and distinguish estimates from observations. Chart headings allow two lines. Counter headings allow three. Use layers for extra artwork. The renderer uses [Plus Jakarta Sans](https://www.npmjs.com/package/@fontsource/plus-jakarta-sans) from the package lock. Keep its license with distributed copies.

## Show a ranking in a vertical video

Run `npx --offline sardine render examples/ranking.json --local --output ranking.mp4` or send the [example](../examples/ranking.json) to `sardine_create`. Choose `ranking.layout` as `list` for numbered rows or `podium` for a race finish. Use a single 9:16 shot. Supply a source. The renderer preserves the order you provide.

- Enter three to eight results in reveal order. The last entry wins. Each `at` is a time in seconds from the start of the shot. Leave at least half a second per entry and for the optional end card.
- Keep labels short. A podium label such as `Red + Blue` splits at the plus sign. Preview long names before export.
- The list replaces the results with an end card. An optional `endCard.footer` replaces the brand on that card. The podium keeps the results visible. It shows `endCard.detail` before the final action, then a single heading and the action below the ranking.

## Compare cards or show shares of a total

Run either example locally or send the JSON to `sardine_create`.

```sh
npx --offline sardine render examples/tiers.json --local --output duels.mp4
npx --offline sardine render examples/grid.json --local --output grid.mp4
```

The [tier list](../examples/tiers.json) pairs cards in up to four rounds. Supply two to four rows. Set each card's `tier` to its row number, starting at one. Use up to four cards per row. Supply the cards in the order you want in the opening deck. The `at` time of each card sets its landing time in seconds. Sardine pairs consecutive landings, left first. It places higher percentages first within a row. Omit a percentage to show the row name instead.

Set one `roundStarts` time per pair. Allow 1.5 seconds before the first landing, 1.25 seconds between landings and 0.3 seconds before the next round or result. The last card must land in the first row with a percentage. The result uses that card's label and value. Allow one second for the result and 1.5 seconds for the optional end card.

The [percentage grid](../examples/grid.json) shows one figure per percentage point. Give two to six positive whole percentages that add up to 100. Use categories that do not overlap. Keep grouped values together when individual shares are unknown. Set the first time to zero, or set a `question` and leave at least one second before the first reveal. The opening question shows the largest share. The figures keep their positions. The labels start in text order and sort by share after the last reveal. Use a single heading line. Allow one second per entry and per optional end card.

## Animate a rotary engine

```sh
npx --offline sardine render examples/rotary.json --local --output engine.mp4
```

The [Wankel example](../examples/rotary.json) tracks one chamber for a full turn before the engine accelerates. Use one `rotary` shot in 9:16 for continuous motion. Select `pixel` or `studio` for the drawing style and `en` or `fr` for the instrument labels. Supply your own headings and detail lines.

- Give both `speed` and `cues` increasing `at` times in seconds. Start at zero and end before the shot ends.
- Set `startDegrees` to the initial rotor angle. At zero, chamber 1 starts intake. Each `speed` key sets the shaft `rpm` and a slow motion divisor called `slowdown`. Set it to 1 for real time. A key with `ramp: true` varies rpm linearly from the preceding key. Keep the divisor constant over a ramp.
- For each cue, supply a `view`, one or two `heading` lines and up to two optional `detail` lines. Use `overview` for the cutaway, `cycle` to follow chamber 1, `chambers` for the phases, `gears` for the rotation ratio and `rate` for the firing rate. Use `pair` with `rotors: 2` to show both rotors side by side. Single cutaways show one rotor even when the counter includes both.
- The [shaft turns three times per rotor turn](https://www.educational-animation.org/en/thermodynamics-of-a-wankel-engine/). The display uses the nominal firing rate for the whole engine, `rpm × rotors ÷ 60`. At 1,200 rpm and a divisor of 40, chamber 1 takes six seconds to complete a cycle.
- The ports, gas flow, ignition and motion blur are schematic. Sardine synthesizes sound from the animation clock. In `cycle` view the pulse follows only chamber 1. Set `music` to zero for silence or supply a voice track to narrate the animation.

## Make a portrait guide

```sh
npx --offline sardine render examples/guide.json --local --output guide.mp4
```

The [study guide](../examples/guide.json) shows all three page layouts. Give each 9:16 shot a `guide` with a series name, a page number in `folio`, a short `kicker` and one to three heading lines. Add optional `tip` and `source` fields. Keep the main text short for phone screens.

- Use `notes` for two or three items on a sheet of paper. Each item has a short label (up to three characters), a title and one or two detail lines. Add a `stamp` if needed.
- Use `columns` for two alternatives. Each has a label, a title and up to three detail lines.
- Use `focus` for one animated `icon`. Choose `clock`, `book`, `ruler`, `compass`, `case` or `calendar`.

Time each entry with `at` in seconds from the start of the shot. Use `guide.captions` for up to eight timed captions instead of the shot caption. Give each caption an `at` time and one or two `lines`. Leave half a second or more per entry and per caption, including the last. To highlight words, set `marker` on the page or caption to an exact substring of one heading or caption line.

## Animate a baby tooth

```sh
npx --offline sardine render examples/tooth.json --local --output tooth.mp4
```

The [tooth example](../examples/tooth.json) uses one `tooth` stage per 9:16 shot. Choose `atlas` for smooth drawings and large headings or `pixel` for a low-resolution drawing with sharp labels. Set the shot duration to control the speed. Each stage has its own camera and motion. You can render any stage independently.

- For a chronological sequence use `intro`, `resorption`, `loose`, `shedding`, `clot`, `healing`, `eruption` and `smile`. Use `atlas` for natural shedding.
- For a flashback start with `extraction`, `clot` and `rewind`, then cut to `resorption`. Both versions of `extraction` and the pixel version of `shedding` show forceps. The drawings simplify anatomy and time. Do not use the animation as instructions for tooth removal.
- Add up to eight `cues` per shot. Set `at` in seconds from the start of the shot. Leave at least 0.5 seconds before the next cue or the end. Use one or two lines in `heading` (36 characters per line). The optional `tag` accepts 28 characters. Use a cue in place of a shot caption.
- Point to a feature with `target`. Use `crown` or `root` before shedding, `platelets` or `fibrin` in the clot, `macrophage` or `gum` during healing and `successor` for the permanent tooth. Preview labels as the camera moves.

## Use your own Cloudflare account

Use one trusted operator for each installation. The bearer can access every movie, issue library codes and start paid jobs. Enable R2 and Workers Paid for the [Container service](https://developers.cloudflare.com/containers/platform/pricing/). The [agent configuration](cloudflare.config.ts) declares the private `MEDIA` bucket binding and a `LibraryItem` Durable Object for each snapshot. Keep the bucket private. [R2 storage and requests](https://developers.cloudflare.com/r2/pricing/) can incur charges.

Choose a unique `cloudflare.agentWorker` in [sardine.config.json](../sardine.config.json). Start Docker. Run `npm ci` at the repository root and replace `YOUR_PROFILE` with your signed-in Cloudflare profile. For a new installation, generate the operator secret once.

```sh
npm ci --prefix agent
(umask 077 && node -e 'require("node:fs").writeFileSync("agent/.env.production","TOKEN="+require("node:crypto").randomBytes(32).toString("hex")+"\n",{flag:"wx"})')
(cd agent && ../node_modules/.bin/cf deploy --profile YOUR_PROFILE --dry-run)
(cd agent && ../node_modules/.bin/cf deploy --profile YOUR_PROFILE --secrets-file .env.production)
```

Append `/mcp` to the deployed HTTPS origin for `SARDINE_URL`. Store the bearer value securely.

```sh
export SARDINE_URL=https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/mcp
export SARDINE_TOKEN="$(node --env-file=agent/.env.production -p 'process.env.TOKEN')"
```

For Studio storage alone, [connect the library](#connect-studio-to-r2). The optional commands below register a second Codex server and run paid examples. Start Codex with the same token variable. The registration stores only its name.

```sh
npx --offline sardine init --cloud --max-usd 0.02
npx --offline sardine render examples/pulse.json --cloud --max-usd 0.02 --output cloud.mp4
```

Other clients can use the same endpoint with a bearer from their own secret store. Use HTTPS POST with a content length. GET on the MCP route returns 405. A completed cloud job gives a relative MP4 path. Download it from the same origin with the bearer header. The CLI handles this with `--output` and refuses to overwrite an existing file. Never put a token in the URL or in a prompt. Restrict local development to loopback.

## Sign in from a phone

For separate personal accounts, use [Google libraries](../README.md#host-private-google-libraries). Select **Open operator library** to reach Cloudflare Access when both methods are active.

This option connects one trusted operator to one existing R2 library. Every allowed identity can read, share and delete **all** snapshots. Use a separate installation if another person needs a separate library.

1. Deploy the private agent and Studio in the same account. In [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), create a self-hosted application for the Studio hostname and the path `/library-access`. Protect this path and its children. Leave the site root public.
2. Set an Allow policy for the operator's exact email address. Choose an identity provider. Record the team name (the label before `.cloudflareaccess.com`) and the application's audience (AUD) tag.
3. Configure the [release checkout](../README.md#push-and-deploy-an-existing-installation) and add both local settings below. Run the release there.

```sh
git config --local sardine.accessTeam YOUR_TEAM
git config --local sardine.accessAudience YOUR_APPLICATION_AUD
npm run release
```

In a private browser, check that Studio opens freely and both `/library-access` and `/library-access/items` require sign-in. On your phone, open **Library → Sign in with Cloudflare**. Sign in with the allowed identity. You can bookmark `/library-access`. **Sign out → Sign out of all apps** ends the Access team session.

Studio checks the signed Access assertion and calls a private library entrypoint through a Worker service binding. The browser never receives an agent token. The free Deploy button and ZIP on other origins work without Access. To return to a static deployment, remove both local settings and run the release before you remove the Access application.

## Connect Studio to R2

With `SARDINE_URL` and `SARDINE_TOKEN` set in your terminal, use the exact origin of a Studio you trust. Omit the path and query.

```sh
npx --offline sardine library --studio https://YOUR-STUDIO.YOUR-SUBDOMAIN.workers.dev
```

Paste the last line, including the agent origin, into **Library → Library code**. Select **Connect**. Keep the operator token out of Studio. A code lasts 60 minutes and grants access to all snapshots on this agent, including sharing and deletion. It cannot run render jobs. **Disconnect** clears the tab's in-memory session. The code remains valid until expiry.

Three extra MCP tools are available on the cloud agent.

| Tool                     | Use                                                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `sardine_library_list`   | List private snapshots. Pass the returned `cursor` to read another page.                                                         |
| `sardine_library_import` | Pass a list item's `id` as `snapshotId`. Copies the project and photos into the persistent agent cache and returns a movie `id`. |
| `sardine_library_save`   | Pass the rendered movie `id`, a `name` and optional `days`. Saves a new private snapshot with editable photos and an MP4.        |

Render the [collage example](#make-a-photo-collage) on the cloud agent. Call `sardine_library_save` with `{"id":"MOVIE_ID","name":"Harbour","days":7}`, then refresh **Library** in Studio. Saving creates no public link. Studio must be able to rebuild the recipe exactly. Keep the original Studio shots, size and frame rate. Keep or mute the score. Custom layers and narration prevent this export.

## Retention and access

- **Save snapshot** uploads settings, filenames and re-encoded photos. Studio keeps the original files and EXIF metadata local. An existing export adds its MP4 up to 95 MB. Agent renders have a separate 40 MB output limit.
- Choose 1–365 days per snapshot, with 30 days by default. Access ends at expiry. A Durable Object alarm removes the snapshot and its files. Incomplete uploads expire after 30 minutes. **Delete snapshot** removes that copy early.
- **Share MP4** gives anyone with the link access to the video alone for up to 24 hours or until the snapshot expires. **Revoke link** stops future access. Recipients can keep downloads.
- Imported photos, recipes and renders have independent copies. Deleting a snapshot leaves the agent cache intact. Agent files persist until you remove them or set [R2 lifecycle rules](https://developers.cloudflare.com/r2/buckets/object-lifecycles/). Scope rules to the relevant prefixes, such as `photos/`, `movies/`, `chunks/` or `outputs/`. Removing shared files can break older projects. Leave `library/` under snapshot management.

## Control work and cost

- The [composition domain](domain/composition.mjs) validates the same schema for both servers. The default is 720 × 1280 at 30 fps. Current limits are 48 shots, 180 seconds, 96 segments, 9,216,000 pixels per frame and 40 MB per file. Use even dimensions and a frame rate that divides the audio sample rate. The four bundled DejaVu faces cover a limited set of scripts. Review glyphs for your language.
- Each visual key includes dimensions, frame rate, renderer revision, shot timing, shot graphics, visible photo IDs and visible layers. It excludes position in the film, shot ID, music and speech. A three-second segment starts with an independent frame. Replacing a photo invalidates only the segments that display it. Reordering shots or changing sound reuses the encoded video. FFmpeg copies H.264 in order and encodes one continuous AAC track. Identical exports also skip assembly.
- A [Durable Object alarm](https://developers.cloudflare.com/durable-objects/api/alarms/) starts each cloud job. Up to three named encoder objects share a queue of missing work with expensive segments first. Their Containers have no internet access or R2 credentials. The Worker streams private video segments to the assembler. Each call shuts down its Container. A busy lane can reject overlapping jobs. Submit one job at a time. A failed job retains completed segments for an explicit retry. The local process uses up to two concurrent FFmpeg tasks per job.
- Supply `maxUsd` for each cloud image tool and each uncached cloud render. The scheduler rejects a render when estimated compute exceeds the allowance. It divides the allowance among missing segments and assembly using [published resource rates](https://developers.cloudflare.com/containers/platform/pricing/), reserves shutdown time and sets a deadline. This limits dispatch. Actual charges can differ due to startup, shutdown, storage, requests, network, subscription and allowances. The server has no cumulative account cap. Set a retention policy for R2 and remove old local cache files when idle. Estimates use scheduling weights and an approximate time model. Measure your own jobs.
- Change the public settings in [one configuration file](../sardine.config.json). Bump `agent.revision` after changing pixel generation, codecs, fonts or audio. Redeploy after a change. The agent and the existing lab share the scene registry, music utilities and price calculations. Add or remove a scene through the [lab guide](../lab/README.md#add-or-remove-a-scene). Scheduling weights are optional. The Node package lock pins the canvas and [DejaVu fonts](https://www.npmjs.com/package/dejavu-fonts-ttf). Keep their licenses when distributing the Container.

## What the tests measured

On 19 December 2026, the same nine-second [example](../examples/pulse.json) took 1.70 seconds on the development Mac and 22.47 seconds on Cloudflare immediately after deployment. Both jobs started with no cached video. The cloud job dispatched three simultaneous tasks, then spent 8.30 seconds on assembly and storage. These are individual job times. They exclude client setup and download. A repeat on each target reused the final file.

Both exports decoded to 270 frames at 720 × 1280 with nine seconds of AAC. FFmpeg measured an overall structural similarity score of 0.9988 across the two videos. Different FFmpeg versions can produce different bytes.

The separate three-second HTTP test took 4.57 seconds for 72 frames. Editing one title took 4.11 seconds and encoded 36 frames. In a six-second local test, muting the score preserved the H.264 stream byte for byte. Changing a timed text layer in a new project encoded only frames 90 through 179.

Use local rendering for short interactive edits. Container startup and assembly can cost more time than encoding. The nine-second cloud compute estimate was $0.00086. That estimate does not include observed cold-start variance. No invoice or resource counters were used for this run. Benchmark longer projects before selecting a parallelism level.

## Verification

```sh
npm ci --prefix lab
npm ci --prefix agent
npm run check
npm run test:lab
npm run agent:smoke
npm run agent:build
```

For the full original Worker suite also set up the [root development variables](../README.md) and Docker, then run `npm test -- --run`. To test the HTTP endpoint locally, create an ignored `agent/.dev.vars` with its own random `TOKEN`, then run `npm run agent:dev -- --port 15276`. In another terminal run `node --env-file=agent/.dev.vars agent/test/smoke.mjs http://localhost:15276/mcp`. To test your deployed endpoint, set `SARDINE_TOKEN` and run `npm run agent:smoke -- "$SARDINE_URL"`. The remote test allows up to $0.015 per paid request across six requests.

The [integration test](test/smoke.mjs) uses the official SDK to test WAV import, immutability, automatic repair, overlapping dispatch, partial reuse, repeat exports, H.264 and AAC decoding, and remote authorization. Look under `out/mcp-*` for videos, contact sheets and job records. Test credentials and media stay outside Git.

`npm run test:lab` also covers [photo transfers](test/photos.test.mjs), [album recovery](test/album-project.test.mjs) and [library access and expiry](test/library.test.mjs).

To test Studio and the library together, use a trusted Studio origin, three distinct non-sensitive JPEGs, desktop Chrome and the agent variables above. The [library test](test/library-smoke.mjs) checks free export, mobile restore, access controls, cloud rendering in two formats, link revocation and deletion. It removes its snapshots and leaves the separate agent cache in place. The second argument sets the dispatch allowance for each of two reviews and two renders. On a deployed agent these can incur charges.

```sh
node agent/test/library-smoke.mjs https://YOUR-STUDIO.YOUR-SUBDOMAIN.workers.dev 0.02 first.jpg second.jpg third.jpg
```
