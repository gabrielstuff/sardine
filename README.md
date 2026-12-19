# Sardine

Render a Short in your browser or run a video factory on Cloudflare. [Try the live JavaScript lab](https://sardine-lab.echo-null.workers.dev) and [compare the measured costs](docs/benchmarks.md).

![Six portrait videos built with Sardine](docs/samples.png)

## Make a film without installing anything

[Open Sardine Studio](https://sardine-lab.echo-null.workers.dev/?studio) in desktop Chrome. Try one of these starting points.

- **Words** — Write “Un coucher de soleil sur la mer” or “Tokyo after dark”. One line or sentence per shot gives you more control. The local templates animate a coastline, a city, mountains, a rotary engine or your words. They do not generate camera footage.
- **Photos** — Choose up to 16 JPEG, PNG, WebP or AVIF files. Move images with the arrows. Try six travel photos, six short lines, 12 seconds and **Photo collage**. Expect a moving full photo, two prints and a split view. The layout changes with the shape.
- **Reference** — Select **Match a video link or file**. Paste a direct HTTPS video URL with cross-origin access or select a local clip. Studio estimates timing, palette, motion, transitions and pixel style. Add your own subject or images. For a social page, use your video file or copy the request for an agent that can view the post. Review the agent's edit plan before applying it.

Select a scene number to check the layout. Choose **Shape**, **Size** and **Create MP4**, then save the MP4 and edit details. The JSON includes filenames and text. Keep your original photos in order. The browser does not upload them. A link contacts its video host. The site needs a working H.264 and AAC encoder. Large exports use more local memory.

Studio supports 9:16, 16:9, 4:3, 3:4, 1:1, 4:5, 9:10, 9.5:16 and 10:16, each at two sizes. For UHD choose 3840 × 2160 or 2160 × 3840. An 8-bit film uses a fixed grid and palette. Auto selects a WebGL 2 filter when available and falls back to CPU. The filter does not require a cloud GPU.

Reference analysis samples six frames per second for up to 30 seconds. Shots need at least half a second. A moving camera or a brief flash can cause false cuts. The analysis does not copy frames, speech, titles or music. Select **Remove** to return to manual timing.

## Connect your agent

Install Node 26, FFmpeg with libx264, and ffprobe. Run these commands **inside this checkout**. The project supplies its own CLI.

```sh
npm ci
npx --offline sardine init --local
```

This renders [The beat between frames](examples/pulse.json), links the [Sardine skill](.agents/skills/sardine/SKILL.md) and registers the local MCP server with Codex or Claude Code when available. Start a fresh agent session. Try “Use Sardine to make a nine-second explanation of the beat. Review the storyboard, then render locally.” Add `--no-register` to test without changing your agent settings.

The [agent guide](agent/README.md) covers the thirteen tools, narration, edits, private Cloudflare deployment, estimated spend and test results. A local render requires no account.

## Render your first Short

Choose a scene in the live lab. Select **Render MP4**, then save the film or its JSON report. Your browser creates the pictures and music. It needs H.264 and AAC support. Try current desktop Chrome. The static page never receives your rendered video.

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
| `media`      | Frame rate and audio sample rate. Each frame must contain a whole number of samples.                   |
| `portrait`   | Ordered scene IDs, section duration, output widths, preview width and keyframe interval                |
| `landscape`  | Movie limits, encoder dimensions, cache revision and title palettes. The first palette is the default. |
| `agent`      | Composition limits, image sizes, cache revision, dispatch limits and scheduling weights                |
| `cloudflare` | Worker names, compatibility date, encoder limits, Container sizes, batch size and usage prices         |

The first output width and first configured Container size are the lab defaults. The instance map gives each size its own results directory. Restart dev servers and rebuild the affected targets after changing settings. The offline caption study keeps its own fixed timing.

Sardine uses [Vite Plus](https://viteplus.dev/guide/build) for the browser build, development server, tests, formatting and checks. The Cloudflare CLI builds the Worker targets with the Cloudflare Vite plugin. Start the browser with `npm run lab:dev` or build the static site with `npm run lab`. Run `npm run test:lab` without Cloudflare credentials or Docker.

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
npm run dev -- --port 5173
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

Install FFmpeg with libx264 and ffprobe for media verification. Set the local token as above. Keep the local server running for the last three commands.

```sh
npm ci --prefix lab
npm ci --prefix agent
npm run check
npm test -- --run
npm run build
npm run verify
npm run bench
npm run bench -- --unique
```

The last command encodes 140 distinct motion clips. The benchmark writes MP4s under `out/` and adds assets to the configured store. Use local mode for experiments. Each run uses new labels.

## Run the clip importer on Cloudflare

Use a Workers Paid account with Containers and R2 enabled. Choose unused Worker names in [sardine.config.json](sardine.config.json). Review the [bindings](cloudflare.config.ts). The project declares a private R2 binding, four named Durable Objects that can start Containers, and a Worker secret named `TOKEN`.

```sh
npx cf auth login
npx cf deploy --dry-run
```

For a live deployment, prepare a separate, ignored `.env.production` with a fresh `TOKEN`. Check the selected account and any existing resources. Run `npx cf deploy --secrets-file .env.production` when you are ready to create billable resources. Set `SARDINE_URL` to the HTTPS origin and export the production `TOKEN` for the CLI. Keep deployment secrets out of the repository.

The clip importer is synchronous. Keep the connection open. After a disconnect or a temporary 502/503, retry the same recipe. Completed assets remain in R2. There is no background job manager, tenant isolation, quota system or automatic deletion. Every holder of the token can start paid work and access known IDs. Use trusted inputs only. Deleting shared media can break old movies.

## Extend it

1. Edit [the template](renderer/cards.py) or add a new normalized input to [the encoder](renderer/server.py). Keep file parsing inside the Container.
2. Validate every pixel-affecting field in [the planner](src/plan.ts). Include it in the serialized recipe. Bump `landscape.cacheRevision` in [sardine.config.json](sardine.config.json) after changing the template, fonts or encoder implementation. New [asset IDs](src/domain/asset-identity.ts) include the relevant media format and resolved card colors. Existing published movies keep their stored bytes. The first submission after this change can encode sources again. Reimport footage when the video description changes.
3. Preserve the [MP4 contract](src/domain/link-movie.ts). Add a test for timing and reuse. Run the checks and include measurements with your contribution.

The Worker links MP4 sample tables without native libraries. The Container uses Debian, FFmpeg, libx264, Pillow and DejaVu fonts. Review their licenses before distributing a built image.
