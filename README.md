# Sardine

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/gabrielstuff/sardine/tree/main)

Deploy your own Studio on the Cloudflare Free plan. Videos render in the browser. [See the setup steps](#host-studio-on-cloudflare).

[Make your first video](https://sardine-lab.echo-null.workers.dev/) · [Download Studio for Cloudflare](https://sardine-lab.echo-null.workers.dev/sardine-studio.zip) · [Contribute](CONTRIBUTING.md)

Sardine is an MIT-licensed toolkit for making short videos. Open Studio in desktop Chrome, press **Export MP4** and play the result. Your device draws the frames and encodes the file. Editing and exporting work without an account. Sign in with Google to keep private snapshots across devices.

| Goal                    | Start here                                                                  | Requirements                                                   |
| ----------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Make a film             | [Studio](https://sardine-lab.echo-null.workers.dev/)                        | Browser with H.264 encoding. AAC is optional for silent films. |
| Host your own Studio    | [Deploy Studio](#host-studio-on-cloudflare)                                 | Free Cloudflare account                                        |
| Work across devices     | [Optional media library](#save-a-project-in-r2)                             | Google sign-in, D1 and R2                                      |
| Automate local renders  | [Agent setup](#connect-your-agent)                                          | Node.js and FFmpeg                                             |
| Run private server jobs | [Private Cloudflare setup](agent/README.md#use-your-own-cloudflare-account) | Workers Paid, R2 and Docker for deployment                     |

![Six portrait videos built with Sardine](docs/samples.png)

## Make a film without installing anything

[Open Sardine Studio](https://sardine-lab.echo-null.workers.dev/?studio) in desktop Chrome. Try one of these starting points.

- **Story** — Write “Un coucher de soleil sur la mer” or “Tokyo after dark”. One line or sentence per shot gives you more control. The local templates animate a coastline, a city, mountains, a rotary engine or your words. They do not generate camera footage.
- **Photos** — Open the **Photos** tab. Choose up to 16 JPEG, PNG, WebP or AVIF files. Move images with the arrows. Try six travel photos, six short lines, 12 seconds and **Photo collage**. Expect a moving full photo, two prints and a split view. The layout changes with the shape.
- **Reference** — Open the **Reference** tab. Paste a direct HTTPS video URL with cross-origin access or select a local clip. Studio estimates timing, palette, motion, transitions and pixel style. Add your own subject or images. For a social page, use your video file or copy the request for an agent that can view the post. Review the agent's edit plan before applying it.

Click a scene thumbnail to preview it. Drag the time ruler to move through frames. Press Space to play or pause when the editor has focus. Choose **Aspect ratio**, **Resolution** and **Export MP4**. Click **Save MP4** to download the video. Large exports need more memory. Switch to a smaller size if the encoder fails. Turn off the soundtrack if your browser lacks AAC encoding.

Use **Save project** to download a JSON file with text, filenames and edit settings. Keep the originals with it. **Open project** asks for the original photos and restores their order by filename. Give each photo a unique name. Local saves and MP4 exports stay on your device. Analysing a link contacts its host.

Studio supports 9:16, 16:9, 4:3, 3:4, 1:1, 4:5, 9:10, 9.5:16 and 10:16, each at two sizes. For UHD choose 3840 × 2160 or 2160 × 3840. An 8-bit film uses a fixed grid and palette. Auto selects a WebGL 2 filter when available and falls back to CPU. The filter does not require a cloud GPU.

Reference analysis samples six frames per second for up to 30 seconds. Shots need at least half a second. A moving camera or a brief flash can cause false cuts. The analysis does not copy frames, speech, titles or music. Select **Remove** to return to manual timing.

## Host Studio on Cloudflare

### With the Deploy to Cloudflare button

1. Select **Deploy to Cloudflare** at the top of this README. Sign in to Cloudflare and connect GitHub or GitLab if prompted.
2. Choose a new repository and an unused Worker name. Keep the default commands `npx cf build` and `npx cf deploy --prebuilt`. Select **Deploy**.
3. Open your new `workers.dev` address in desktop Chrome. Select **Export MP4** and play the result.

The [Cloudflare setup](https://developers.cloudflare.com/workers/platform/deploy-buttons/) creates a copy of the source and connects it to Workers Builds. Push to your copy's production branch to update your site. The button publishes only Studio. It needs no Docker, R2 bucket, API key or paid Container. For the private render service, follow the [agent guide](agent/README.md#use-your-own-cloudflare-account).

### Upload the Studio ZIP to a Worker without Git

1. Download the [Studio ZIP](https://sardine-lab.echo-null.workers.dev/sardine-studio.zip). Keep it zipped. The source archive from GitHub contains different files.
2. Open [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) in your account. Select **Create application**, then **Upload your static files**.
3. Upload the ZIP. Check that the file list includes `index.html` and the `_nuxt` folder. Choose an unused Worker name and select **Deploy**.
4. Open your new `workers.dev` address in desktop Chrome. Select **Export MP4**, play the result and select **Save MP4**.
5. To update, open that Worker, select **New deployment**, upload the new Studio ZIP and select **Deploy**.

The ZIP contains the built Nuxt 5 alpha frontend. [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) serves the editor on Workers Free. The browser renders and encodes the video. This setup needs no build command, API token, R2 bucket or paid Container.

### With source code and the Cloudflare CLI

From the repository root, use Node 26 and npm. Both `npm run deploy` and `npm run studio:deploy` build the site, prepare the same ZIP and run a preview. Publication requires `--publish`, a Worker name and a profile. Neither command pushes Git changes.

```sh
npm ci
npm run studio:deploy -- --name my-film-studio
```

Find the archive at `out/sardine-lab/sardine-studio.zip`. For a live Worker, choose an unused name and an explicit Cloudflare profile. Confirm the selected account. Enable a workers.dev subdomain for that account if necessary.

```sh
npx --offline cf auth create studio
npx --offline cf auth whoami --profile studio
npm run studio:deploy -- --profile studio --name my-film-studio --publish
```

Use the printed HTTPS address to try an export. The command stages only public assets in an isolated folder. It refuses to overwrite a Worker by name. To replace a Studio installation you control, repeat the publish command with `--update-url https://my-film-studio.YOUR-SUBDOMAIN.workers.dev`. An update replaces the active deployment. [Workers static asset requests are free](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). The [optional server renderer](https://developers.cloudflare.com/containers/platform/pricing/) needs Workers Paid. The default `dev`, `build` and `deploy` commands now target Studio. The [clip importer](#run-the-clip-importer-on-cloudflare) has its own commands.

## Save a project in R2

Select **Library → Sign in with Google**. Check the email above **Save a snapshot**. Set a name and a retention period. Export first to include the MP4. Select **Save snapshot** and wait for confirmation. On another device, sign in with the same Google account and select **Preview** or **Open**. If sign-in opens a new tab, return to your original tab to keep your edits.

**Share MP4** gives anyone with the link access to that video for up to 24 hours. **Revoke link** stops future access. **Sign out** ends this browser session. Close the editor to remove the current edit from the screen.

The [operator library](#open-the-operator-library) remains separate. Switching Google accounts never grants access to the agent's media. To move one of your own projects, open it in the operator library, return to your personal library and save a new snapshot.

### Host private Google libraries

The public Deploy button and ZIP install the static editor. To add accounts, use the repository. This setup runs without the agent or Containers.

1. Choose a Worker name in `cloudflare.publicLabWorker` in `sardine.config.json`. Set up your workers.dev subdomain. Enable R2 and create a fresh D1 database. Keep one dedicated database and private R2 bucket per deployment. The CLI provisions the bucket. Studio creates its D1 table and index on first use.
2. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a Web application client. Use the exact redirect URI `https://WORKER.SUBDOMAIN.workers.dev/auth/google`. Configure your support address, Studio homepage and `/privacy` page. Review the policy for your installation. Set the audience and publish the app when ready.
3. Create a private JSON file **outside the repository**. Set `NUXT_APP_SECRET` to a new random value (for example, the output of `openssl rand -hex 32`). Add `NUXT_OAUTH_GOOGLE_CLIENT_ID` and `NUXT_OAUTH_GOOGLE_CLIENT_SECRET`. Keep this file private and stable. Changing the app secret ends existing sessions.
4. From the repository root, build and test. Verify the Worker name and profile before deploying. Use a new Worker or one that you intend to replace.

```sh
npm ci
export SARDINE_WORKERS_SUBDOMAIN=YOUR_SUBDOMAIN
export SARDINE_ACCOUNTS_DATABASE=YOUR_D1_DATABASE_ID
npm run studio:check-build
npx --offline cf deploy --prebuilt --profile YOUR_PROFILE --secrets-file /absolute/path/to/secrets.json
```

For the [three-Worker release](#push-and-deploy-an-existing-installation), set `git config --local sardine.accountsDatabase YOUR_D1_DATABASE_ID` and `git config --local sardine.studioSecretsFile /absolute/path/to/secrets.json`. Keep these settings on the release checkout. Run `npm run release` without the exported build variables. An installation can also keep Cloudflare Access on `/library-access` for the operator.

The optional Nuxt server uses `nuxt-auth-utils` for Google OAuth state and a sealed one-day cookie. D1 stores a hash of the stable Google subject on each snapshot reservation. No account row is needed for an empty library. All private reads and writes check the owner. R2 holds the files. A SQLite Durable Object handles each upload, share and cleanup alarm. After `cf build`, `npm run studio:check-build` tests the compiled Worker and static assets with [@cloudflare/test-server](https://developers.cloudflare.com/workers/testing/test-server/). Remote bindings are disabled. The account test uses two Google identities with the same email address, local storage and simulated Google responses.

[Workers Free](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [SQLite Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) include limited daily usage. [R2 Standard](https://developers.cloudflare.com/r2/pricing/) includes 10 GB-months across the account. The default `library` settings reserve up to 2 GB per user and 9 GB in total, based on the maximum file sizes for each snapshot. Account usage elsewhere, operations and storage beyond free allowances can incur charges. Check billing and usage before opening registration.

### Open the operator library

Select **Open operator library** when shown. This option requires a [private agent](agent/README.md#use-your-own-cloudflare-account) with Workers Paid and R2. All authorized operators can access this single library.

1. With [Cloudflare Access configured](agent/README.md#sign-in-from-a-phone), select **Library → Sign in with Cloudflare** or bookmark `/library-access` on your Studio. If sign-in opens a new tab, return to the original tab to keep your edits. For a code instead, select **Use a library code** if shown, then **Copy command**. Run it in the project folder with the [agent environment variables](agent/README.md#connect-studio-to-r2) set. Paste the complete line into **Library code** and select **Connect**. Keep the code private. It grants access to the whole library for one hour.
2. Set **Project name** and **Keep (days)**. Select **Save snapshot** to upload settings, filenames and resized photo copies. Export first to include the MP4 (up to 95 MB). The default retention period is 30 days.
3. Connect on another device and select **Open** to replace the current project. **Preview** plays a saved MP4. **Share MP4** lets anyone with the link download it for up to 24 hours. Select **Revoke link** to stop access.

Snapshot deletion and expiry leave separate agent copies intact. See [retention and access](agent/README.md#retention-and-access).

## Connect your agent

Install Node 26, FFmpeg with libx264, and ffprobe. Run these commands **inside this checkout**. The project supplies its own CLI.

```sh
npm ci
npx --offline sardine init --local
```

This renders [The beat between frames](examples/pulse.json), links the [Sardine skill](.agents/skills/sardine/SKILL.md) and registers the local MCP server with Codex or Claude Code when available. Start a fresh agent session. Try “Use Sardine to make a nine-second explanation of the beat. Review the storyboard, then render locally.” Add `--no-register` to test without changing your agent settings.

The [agent guide](agent/README.md) covers MCP tools, [photo collages](agent/README.md#make-a-photo-collage), narration, edits, private Cloudflare deployment, estimated spend and test results. A local render requires no account.

## Render your first Short

Choose a scene in the [render lab](https://sardine-lab.echo-null.workers.dev/?lab). Select **Render MP4**, then save the film or its JSON report. Your browser creates the pictures and music. It needs H.264 and AAC support. Try current desktop Chrome. The static page never receives your rendered video.

To run the same scenes from a script, install Node 26 and FFmpeg with libx264 and ffprobe. Use the commands below. Each film lasts 12 seconds and has 360 pictures at 1080 × 1920.

```sh
npm ci
npm run lab:server -- metro
npm run lab:server
npm run lab:verify -- out/native
```

Look in `out/native` for MP4s and CPU measurements. Edit one module in [lab/scenes](lab/scenes) to change its pictures and sound. [The lab guide](lab/README.md) explains browser export, the private Container benchmark and cost collection.

## Configure Sardine

Edit [sardine.config.json](sardine.config.json) for public settings. Keep secrets in the environment. The browser build can include this JSON.

| Section      | Purpose                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| `studio`     | Aspect ratios, default duration, input limits, sampling rate and pixel palette                         |
| `library`    | Photo and video upload limits, access code lifetime, retention and sharing                             |
| `media`      | Frame rate and audio sample rate. Each frame must contain a whole number of samples.                   |
| `portrait`   | Ordered scene IDs, section duration, output widths, preview width and keyframe interval                |
| `landscape`  | Movie limits, encoder dimensions, cache revision and title palettes. The first palette is the default. |
| `agent`      | Composition limits, image sizes, cache revision, dispatch limits and scheduling weights                |
| `cloudflare` | Worker names, compatibility date, encoder limits, Container sizes, batch size and usage prices         |

The first output width and first configured Container size are the lab defaults. The instance map gives each size its own results directory. Restart dev servers and rebuild the affected targets after changing settings. The offline caption study keeps its own fixed timing.

Studio uses [Nuxt 5](https://nuxt.com/) (pinned alpha), [Nuxt UI](https://ui.nuxt.com/) and [Vite Plus](https://viteplus.dev/guide/build). Nuxt generates a static client. The Cloudflare Worker serves the client, the render lab and the ZIP. No server rendering or remote fonts are required. The Cloudflare CLI builds the Worker targets with the Cloudflare Vite plugin. Start the browser with `npm run lab:dev` or build the static site with `npm run lab`. Run `npm run test:lab` without Cloudflare credentials or Docker.

[Add or remove a scene](lab/README.md#add-or-remove-a-scene) by editing one scene module and its registration. An agent can start with the same two files.

## Push and deploy an existing installation

Use a named Cloudflare CLI profile. Set the profile and the expected workers.dev subdomain once in the local Git configuration. Linked worktrees share these settings. Keep account identifiers and secrets out of the source tree.

```sh
git config --local sardine.cloudflareProfile YOUR_PROFILE
git config --local sardine.workersSubdomain YOUR_SUBDOMAIN
npm run release -- --dry-run
npm run release
```

Install the root, lab and agent dependencies first. Start Docker. Run the checks below and commit your changes on a branch. The release command verifies the three existing Worker addresses and the two private TOKEN bindings. It runs `npm run check` and the test suite before preparing the builds. The dry run stops here.

The full command pushes the current branch to the same branch on `origin`, verifies its commit and deploys the prepared builds. It updates the agent, private measurement service and public browser lab. It leaves the separate clip importer alone. A regular `git push` has no deployment side effects. If a deployment fails after the push, fix the problem and rerun the command. Each service deploys independently.

## Reuse encoded shots

Import a clip once, put it in different timelines, and download each version as a seekable MP4. Changing a title runs one encoder. Changing the order runs none.

The Cloudflare server is a working prototype for one trusted operator. It makes 1280 × 720 H.264 MP4 files, with optional stereo AAC. It includes a small animated title template and accepts MP4 footage. See the [measurements and design](docs/design.md) for what this saves and where it stops helping.

## Try a portrait Short without an account

The [Shorts study](docs/shorts.md) includes an original 18-second animation, an editor that runs in your browser and a cost comparison. The editor uses a prepared 720 × 1280 film and the same MP4 linker as the Worker. It exports MP4, VTT and JSON. Start here to try an edit without Docker or a Cloudflare plan.

Install Node 26, Rust with rustup and FFmpeg. Run `npm ci` and `node examples/shorts/render.ts --studio`. Open `out/clean.html` in a recent Chromium browser. Save an MP4, change caption five, then save again. Only one two-second section should need an encoder. See [setup and verification](docs/shorts.md#how-to-try-the-editor) for exact commands.

## Make your first movie

Use Node 24.11+ or 26, npm, and a running Docker engine. From the project root, run the following in a terminal. The token stays in an ignored file. The setup command refuses to overwrite an existing token.

```sh
npm ci
node -e 'require("node:fs").writeFileSync(".dev.vars", "TOKEN="+crypto.randomUUID()+crypto.randomUUID()+"\n", {flag:"wx",mode:0o600})'
npm run importer:dev -- --port 5173
```

Wait until the local Container build finishes. Open another terminal in the same folder and run these commands.

```sh
npm run render
npm run render -- examples/sardine.json second.mp4
```

Open `sardine.mp4`. The first run uses three distinct cards in four shots. The second reports `rendered: 0` and returns the same movie path. Change one title in [the example](examples/sardine.json) and repeat. If the dev server chose another port, set `SARDINE_URL` to its origin.

## Make a series

Run `npm run factory`. The [factory example](examples/factory.ts) makes three nine-second port films with an original [soundtrack](examples/score.ts). Each film uses a common opening and ending. A fresh run encodes five visual sources across nine placements. Edit the destination list and run it again. The files are in `out/`.

## Use your own footage

Save this recipe with your media as `cut.json`. Run `npm run render -- cut.json cut.mp4`. Use recipes and files you trust. The command uploads each referenced file to the configured Worker.

```json
{
	"audioFile": "music.wav",
	"shots": [
		{ "title": "Lisbon", "label": "FIELD NOTES", "motion": 45, "frames": 60 },
		{ "file": "harbour.mp4", "frames": 120 },
		{ "title": "Next stop", "palette": "coral", "frames": 60 }
	]
}
```

- Paths are relative to the recipe. A shot lasts `frames / 30` seconds. A shorter cut keeps the beginning. A longer cut holds the last picture. Repeat a shot to loop it.
- Titles have 1–48 characters. Optional fields include `label` (1–48), `palette` (`abyss`, `coral`, `paper`) and `motion` (1–120 generated pictures, default 1). Check font coverage for your language.
- Video imports use the first video track, fit the picture inside 720p and discard audio. Use SDR footage up to 15 seconds per clip. Supply a separate PCM WAV that covers the entire cut for sound. Longer audio is trimmed.
- Allow 16 MiB per import and per encoded asset. Recipes allow 64 KiB, 256 shots and ten minutes. The MP4 uses 32-bit offsets. Holds use variable frame durations. Editors that require constant frame rate may need a conversion.

## Drive it from another application

Send `Authorization: Bearer <TOKEN>` with every request. Send a content length on POST. Import once and reuse the returned IDs to avoid repeat uploads.

| Request                 | Input and result                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| `POST /assets/video`    | Send MP4 bytes. Returns `id`, `seconds` and `rendered`.                                           |
| `POST /assets/audio`    | Send WAV bytes. Returns the same fields.                                                          |
| `POST /movies`          | Send JSON. Replace `file` with `asset` and `audioFile` with `audio`, using the corresponding IDs. |
| `GET /movies/<id>.mp4`  | Streams the file. Supports a single byte range, ETag and If-Range.                                |
| `HEAD /movies/<id>.mp4` | Returns size and ETag.                                                                            |

The movie response gives the relative `path`, total `bytes`, `indexBytes`, timeline `frames`, encoded video `samples`, `unique` visual sources and newly `rendered` cards. The path requires the token. Keep it on your server. Raw browser video tags cannot set this bearer header.

## Verify

For Studio alone, run `npm ci` and `npm run studio:verify` with desktop Chrome installed. This tests the packaged app, including project recovery, cancellation and exports at all configured sizes. No Cloudflare login is required.

For a release, install Node 26 and rustup. The [toolchain file](rust-toolchain.toml) selects Rust 1.91.1, rustfmt, Clippy and the WebAssembly target. Run `npm run check`. It checks the Worker types, Nuxt configurations, authentication routes and Vue templates. Vite+ fails on warnings and invalid throws. [nuxt-harness](https://github.com/edumapper/nuxt-harness) runs its static checks and typed ESLint rules on both Nuxt projects. Run `npm run lint` for lint checks alone. The quality package uses TypeScript 6 for Vue and ESLint. The Workers use TypeScript 7.

Run `npm run check:unused` to check the import graph with Knip. The release checks include this step. [knip.ts](knip.ts) lists the Worker entry points, Docker commands and Nuxt routes. It reads the scene list from [sardine.config.json](sardine.config.json). TypeScript also reports unused locals and parameters.

The Studio archive and login Worker omit build timestamps and random build IDs. Compare builds from the same commit with the same account settings, dependencies and toolchain.

The browser test exports the same project twice and compares the MP4 bytes. The native test repeats encoding and assembly without a cache. These checks use the same machine, input files, fonts and encoder versions. Different browsers, hardware and codecs can change output bytes. The browser omits the MP4 creation timestamp. Timing reports, login sessions, share links and job IDs vary by design.

Use TypeScript for the Workers, Studio, CLI, MCP server, tests and examples. Use `<script setup lang="ts">` in Vue components. Rust builds the native importer and the WebAssembly pixel kernel. The kernel supplies the CPU pixel filter and the lookup table for WebGL. Edit [shared types](renderer/src/lib.rs) in Rust. Run `npm run generate` to update the [ts-rs declarations](lab/domain/contracts.ts) and embedded kernel. Commit both generated files. The Cloudflare button uses these files directly, so Studio users do not need a Rust compiler.

`npm run check:rust` checks formatting, Clippy, Rust tests and generated file consistency. Worker failure events use evlog. Record the operation, HTTP status and error category. Keep request data, credentials and provider messages out of logs.

For the full suite, install FFmpeg with libx264, ffprobe and Docker. Tests create a temporary local credential. Only the last three commands below require a running local importer and its development token.

```sh
npm ci
npm ci --prefix lab
npm ci --prefix agent
npm run check
npm test -- --run
npm run importer:build
npm run verify
npm run bench
npm run bench -- --unique
```

The last command encodes 140 distinct motion clips. The benchmark writes MP4s under `out/` and adds assets to the configured store. Use local mode for experiments. Each run uses new labels.

## Run the clip importer on Cloudflare

Use a Workers Paid account with Containers and R2 enabled. Choose unused Worker names in [sardine.config.json](sardine.config.json). Review the [bindings](renderer/cloudflare.config.ts). The project declares a private R2 binding, four named Durable Objects that can start Containers, and a Worker secret named `TOKEN`.

```sh
npx cf auth login
npm run importer:deploy -- --dry-run
```

For a live deployment, prepare a separate, ignored `.env.production` at the repository root with a fresh `TOKEN`. Check the selected account and any existing resources. Run `npm run importer:deploy -- --secrets-file ../.env.production` when you are ready to create billable resources. Set `SARDINE_URL` to the HTTPS origin and export the production `TOKEN` for the CLI. Keep deployment secrets out of the repository.

The clip importer is synchronous. Keep the connection open. After a disconnect or a temporary 502/503, retry the same recipe. Completed assets remain in R2. There is no background job manager, tenant isolation, quota system or automatic deletion. Every holder of the token can start paid work and access known IDs. Use trusted inputs only. Deleting shared media can break old movies.

## Extend it

1. Edit [the template](renderer/src/cards.rs) or add a new normalized input to [the encoder](renderer/src/encoder.rs). Keep file parsing inside the Container.
2. Validate every pixel-affecting field in [the planner](src/plan.ts). Include it in the serialized recipe. Bump `landscape.cacheRevision` in [sardine.config.json](sardine.config.json) after changing the template, fonts or encoder implementation. New [asset IDs](src/domain/asset-identity.ts) include the relevant media format and resolved card colors. Existing published movies keep their stored bytes. The first submission after this change can encode sources again. Reimport footage when the video description changes.
3. Preserve the [MP4 contract](src/domain/link-movie.ts). Add a test for timing and reuse. Run the checks and include measurements with your contribution.

The Worker links MP4 sample tables without native libraries. The Container uses Debian, FFmpeg, libx264, tiny-skia, fontdue and DejaVu fonts. Review their licenses before distributing a built image.
