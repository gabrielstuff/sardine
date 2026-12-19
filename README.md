# Sardine

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/gabrielstuff/sardine/tree/main)

Deploy your own Studio on the Cloudflare Free plan. Videos render in the browser. [See the setup steps](#host-studio-on-cloudflare).

[Make your first video](https://sardine-lab.echo-null.workers.dev/) · [Download Studio for Cloudflare](https://sardine-lab.echo-null.workers.dev/sardine-studio.zip) · [Contribute](CONTRIBUTING.md)

Sardine is an MIT-licensed toolkit for making short videos. Open Studio in desktop Chrome, press **Export MP4** and play the result. Your device draws the frames and encodes the file. The hosted Studio needs no account.

| Goal                    | Start here                                                                  | Requirements                                                   |
| ----------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Make a film             | [Studio](https://sardine-lab.echo-null.workers.dev/)                        | Browser with H.264 encoding. AAC is optional for silent films. |
| Host your own Studio    | [Deploy Studio](#host-studio-on-cloudflare)                                 | Free Cloudflare account                                        |
| Automate local renders  | [Agent setup](#connect-your-agent)                                          | Node.js and FFmpeg                                             |
| Run private server jobs | [Private Cloudflare setup](agent/README.md#use-your-own-cloudflare-account) | Workers Paid, R2 and Docker for deployment                     |

![Six portrait videos built with Sardine](docs/samples.png)

## Make a film without installing anything

[Open Sardine Studio](https://sardine-lab.echo-null.workers.dev/?studio) in desktop Chrome. Try one of these starting points.

- **Story** — Write “Un coucher de soleil sur la mer” or “Tokyo after dark”. One line or sentence per shot gives you more control. The local templates animate a coastline, a city, mountains, a rotary engine or your words. They do not generate camera footage.
- **Photos** — Open the **Photos** tab. Choose up to 16 JPEG, PNG, WebP or AVIF files. Move images with the arrows. Try six travel photos, six short lines, 12 seconds and **Photo collage**. Expect a moving full photo, two prints and a split view. The layout changes with the shape.
- **Reference** — Open the **Reference** tab. Paste a direct HTTPS video URL with cross-origin access or select a local clip. Studio estimates timing, palette, motion, transitions and pixel style. Add your own subject or images. For a social page, use your video file or copy the request for an agent that can view the post. Review the agent's edit plan before applying it.

Click a scene thumbnail to preview it. Drag the time ruler to move through frames. Press Space to play or pause when the editor has focus. Choose **Aspect ratio**, **Resolution** and **Export MP4**. Click **Save MP4** to download the video. Large exports need more memory. Switch to a smaller size if the encoder fails. Turn off the soundtrack if your browser lacks AAC encoding.

Use **Save project** to keep your work before rendering. **Open project** restores the JSON settings. For a collage, select the original files together when prompted. Sardine matches their names and restores their order. Give different photos unique filenames. Keep the originals and project together. JSON contains text, filenames and edit settings. The browser does not upload your files. Analysing a link contacts its host.

Studio supports 9:16, 16:9, 4:3, 3:4, 1:1, 4:5, 9:10, 9.5:16 and 10:16, each at two sizes. For UHD choose 3840 × 2160 or 2160 × 3840. An 8-bit film uses a fixed grid and palette. Auto selects a WebGL 2 filter when available and falls back to CPU. The filter does not require a cloud GPU.

Reference analysis samples six frames per second for up to 30 seconds. Shots need at least half a second. A moving camera or a brief flash can cause false cuts. The analysis does not copy frames, speech, titles or music. Select **Remove** to return to manual timing.

## Host Studio on Cloudflare

### With the Deploy to Cloudflare button

1. Select **Deploy to Cloudflare** at the top of this README. Sign in to Cloudflare and connect GitHub or GitLab if prompted.
2. Choose a new repository and an unused Worker name. Keep the default commands `npx cf build` and `npx cf deploy --prebuilt`. Select **Deploy**.
3. Open your new `workers.dev` address in desktop Chrome. Select **Export MP4** and play the result.

The [Cloudflare setup](https://developers.cloudflare.com/workers/platform/deploy-buttons/) creates a copy of the source and connects it to Workers Builds. Push to your copy's production branch to update your site. The button publishes only Studio. It needs no Docker, R2 bucket, API key or paid Container. For the private render service, follow the [agent guide](agent/README.md#use-your-own-cloudflare-account).

### With a ZIP and no Git account

1. Download the [Studio ZIP](https://sardine-lab.echo-null.workers.dev/sardine-studio.zip). Keep it zipped. The source archive from GitHub contains different files.
2. Open [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) in your own account. Select **Create application**, then **Get started** for Pages and **Drag and drop your files**.
3. Choose a project name. Drop the ZIP and deploy it. Open the assigned `pages.dev` address, create the example MP4 and play it with sound.
4. To update, create a new deployment inside the same Pages project and upload a new ZIP. Check the preview before promoting it.

This uses [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/). The static files fit the [Free plan limits](https://developers.cloudflare.com/pages/platform/limits/). No domain purchase, Docker, access token, storage bucket or paid Container is required. Cloudflare hosts the application. Each viewer supplies the render compute. A Direct Upload project cannot later switch to Git integration. Create a separate project if you want that workflow.

### With source code and the Cloudflare CLI

From the repository root, use Node 26 and npm. The first deployment command builds a site, prepares the same ZIP and runs a dry run. It does not publish or push Git changes.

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

## Connect your agent

Install Node 26, FFmpeg with libx264, and ffprobe. Run these commands **inside this checkout**. The project supplies its own CLI.

```sh
npm ci
npx --offline sardine init --local
```

This renders [The beat between frames](examples/pulse.json), links the [Sardine skill](.agents/skills/sardine/SKILL.md) and registers the local MCP server with Codex or Claude Code when available. Start a fresh agent session. Try “Use Sardine to make a nine-second explanation of the beat. Review the storyboard, then render locally.” Add `--no-register` to test without changing your agent settings.

The [agent guide](agent/README.md) covers the thirteen tools, narration, edits, private Cloudflare deployment, estimated spend and test results. A local render requires no account.

## Render your first Short

Choose a scene in the [render lab](https://sardine-lab.echo-null.workers.dev/?lab). Select **Render MP4**, then save the film or its JSON report. Your browser creates the pictures and music. It needs H.264 and AAC support. Try current desktop Chrome. The static page never receives your rendered video.

To run the same scenes from a script, install Node 26 and FFmpeg with libx264 and ffprobe. Use the commands below. Each film lasts 12 seconds and has 360 pictures at 1080 × 1920.

```sh
npm ci
npm run lab:server -- metro
npm run lab:server
npm run lab:verify -- out/native
```

Look in `out/native` for MP4s and CPU measurements. Edit one module in [lab/scenes](lab/scenes) to change its pictures and sound. [The lab guide](lab/README.md) explains browser export, the private Container benchmark and cost collection. Only the original editing study below needs Python on your machine.

## Configure Sardine

Edit [sardine.config.json](sardine.config.json) for public settings. Keep secrets in the environment. The browser build can include this JSON.

| Section      | Purpose                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| `studio`     | Aspect ratios, default duration, input limits, sampling rate and pixel palette                         |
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

Install the root, lab and agent dependencies first. Start Docker. Run the checks below and commit your changes on a branch. The release command checks the three existing Workers against the expected subdomain, checks for the two private TOKEN bindings and prepares the builds. The dry run stops here.

The full command pushes the current branch to the same branch on `origin`, verifies its commit and deploys the prepared builds. It updates the agent, private measurement service and public browser lab. It leaves the separate clip importer alone. A regular `git push` has no deployment side effects. If a deployment fails after the push, fix the problem and rerun the command. Each service deploys independently.

## Reuse encoded shots

Import a clip once, put it in different timelines, and download each version as a seekable MP4. Changing a title runs one encoder. Changing the order runs none.

The Cloudflare server is a working prototype for one trusted operator. It makes 1280 × 720 H.264 MP4 files, with optional stereo AAC. It includes a small animated title template and accepts MP4 footage. See the [measurements and design](docs/design.md) for what this saves and where it stops helping.

## Try a portrait Short without an account

The [Shorts study](docs/shorts.md) includes an original 18-second animation, an editor that runs in your browser and a cost comparison. The editor uses a prepared 720 × 1280 film and the same MP4 linker as the Worker. It exports MP4, VTT and JSON. Start here to try an edit without Docker or a Cloudflare plan.

With Python 3.12, Pillow, NumPy, Node 26 and FFmpeg installed, run `python examples/shorts/render.py --studio`. Open `out/clean.html` in a recent Chromium browser. Save an MP4, change caption five, then save again. Only one two-second section should need an encoder. See [setup and verification](docs/shorts.md#how-to-try-the-editor) for exact commands.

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

Run `npm run factory`. The [factory example](examples/factory.mjs) makes three nine-second port films with an original [soundtrack](examples/score.mjs). Each film uses a common opening and ending. A fresh run encodes five visual sources across nine placements. Edit the destination list and run it again. The files are in `out/`.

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

For the full suite, install FFmpeg with libx264, ffprobe and Docker. Tests create a temporary local credential. Only the last three commands below require a running local importer and its development token.

```sh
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

1. Edit [the template](renderer/cards.py) or add a new normalized input to [the encoder](renderer/server.py). Keep file parsing inside the Container.
2. Validate every pixel-affecting field in [the planner](src/plan.ts). Include it in the serialized recipe. Bump `landscape.cacheRevision` in [sardine.config.json](sardine.config.json) after changing the template, fonts or encoder implementation. New [asset IDs](src/domain/asset-identity.ts) include the relevant media format and resolved card colors. Existing published movies keep their stored bytes. The first submission after this change can encode sources again. Reimport footage when the video description changes.
3. Preserve the [MP4 contract](src/domain/link-movie.ts). Add a test for timing and reuse. Run the checks and include measurements with your contribution.

The Worker links MP4 sample tables without native libraries. The Container uses Debian, FFmpeg, libx264, Pillow and DejaVu fonts. Review their licenses before distributing a built image.
