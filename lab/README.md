# Render lab

[Open the hosted demo](https://sardine-lab.echo-null.workers.dev/?lab) or run these commands from the repository root with Node 26. The browser, Node and the Linux Container use the same TypeScript scenes. The separate Worker at the repository root links cached landscape footage.

## Use the public demo

Choose a film and press Play for a silent preview. Select a resolution, render, then play the result with sound. Download the MP4 and the cost report before choosing another film. The browser needs WebCodecs with H.264 and AAC support. Device support varies. The browser computes the video locally, even when it loads the app from Cloudflare.

## Build a film

```sh
npm ci
npm run test:lab
npm run lab
npm run lab:browser
npm run lab:server
npm run lab:verify -- out/browser out/native
```

The browser test uses an installed Chrome via Playwright. Set `CHROME_CHANNEL` for another compatible installation. The local encoder needs FFmpeg with libx264. Verification also needs ffprobe. The Node path measures process CPU plus FFmpeg CPU. A Linux cgroup counter can include other processes on a shared host.

Run `npm run lab:browser -- --benchmark` after building the Lab. Chrome times three exports of each scene at the default resolution. Three more tabs then export each scene concurrently. The test compares complete MP4 files by SHA-256 and fails on a mismatch. See `out/browser/results.json` for the individual times and median in milliseconds. Use `--benchmark --width 720` for the smaller preset. These results go to `out/browser/720/`. Use the same computer, browser and encoder for comparisons. Different graphics drivers can change the pixels.

New scenes use the same canvas settings as the Studio export by default. A scene can set `acceleratedCanvasMinWidth` to let the browser accelerate drawing at or above a measured output width. Metro starts at 720 pixels and Reef at 1080. The renderer selects this once per export. Test repeatability under load before changing a threshold.

Pick one scene with `npm run lab:server -- reef`. Find every available ID in `portrait.sceneIds` in [sardine.config.json](../sardine.config.json). The static bundle goes into `out/sardine-lab/`. Serve that directory on localhost or HTTPS. Use the [Studio upload guide](../README.md#host-studio-on-cloudflare) for a public installation. Studio opens at the site root. The six demo scenes remain available at `/?lab`.

## Add or remove a scene

1. Copy [scenes/reef.ts](scenes/reef.ts) to `scenes/harbor.ts`. Set the title, style, episode, drawing function and music in that module. Keep its episode and melody independent of list order.
2. Add `"harbor"` to `portrait.sceneIds` in [sardine.config.json](../sardine.config.json). Use lowercase letters, digits and hyphens. Start with a letter. The IDs `ready`, `usage` and `results` have other uses. Only add trusted source code.
3. Run `npm run test:lab`, `npm run lab:dev` and `npm run lab:server -- harbor`. Visit the local site at `/#harbor` and inspect `out/native/harbor.mp4`. Rebuild and deploy both targets to publish the scene.
4. To remove it, delete the ID and its module. Run the tests again. Keep at least one scene. The browser menu, Worker routes, CLI, metering and reports all use the same list. Archive old measurement sets before changing the catalog.

The [scene loader](films.ts) calls `draw(context, time, section)` on a 720 × 1280 grid. Each of four sections has three seconds of authored animation. Playback scales this clock to the configured section duration. Draw a complete frame at every time. The [music synthesizer](domain/music.ts) uses the same section clock. Choose a stable MIDI root and stride or implement `music(note, section)` as in [the signal diagram](scenes/sound.ts).

The browser [encoder](browser/encode-mp4.ts) accepts a progress callback. The [FFmpeg encoder](ffmpeg.ts) returns bytes and measurements to the CLI or HTTP handler. Neither scene modules nor the shared drawing and music functions need a browser, a filesystem or a Cloudflare binding. The [cost calculator](domain/container-cost.ts) accepts measured counters and rates. A replay uses the rates saved with each measurement.

## Deploy the private server test

The dedicated lab Worker uses a separate configuration in this folder. Install the lab build dependencies in addition to the root dependencies. Use Docker, a Workers Paid account and a Cloudflare CLI profile. Inspect the target account and check the names in [sardine.config.json](../sardine.config.json) before deployment.

```sh
npm ci --prefix lab
cd lab
npx cf auth whoami
node -e 'require("node:fs").writeFileSync(".env.production","TOKEN="+crypto.randomUUID()+crypto.randomUUID()+"\n",{flag:"wx",mode:0o600})'
npx cf deploy --dry-run
npx cf deploy --secrets-file .env.production
cd ..
```

Use a new private token. Pass `--profile NAME` to each cf command if needed. The public lab has no deployment secrets. The private endpoint accepts only fixed scenes, requires the bearer token and can start billable work. Keep it private. Do not send the token to another operator's service.

## Measure a run

Set `SARDINE_BENCH_URL` to the HTTPS origin returned for **your private Worker**. The commands below run six fresh jobs on each size. The default batch size is three. A successful response includes the movie and its sample ID. Output files replace earlier results with the same names. Archive earlier results before repeating a series.

```sh
npm run lab:cloud
SARDINE_SIZE=standard-4 npm run lab:cloud
npm run lab:verify -- out/cloud out/cloud4
```

Select individual IDs after `--` to resume a partial series. The client verifies 401 and 404 responses before starting work. It rejects a response from the wrong tier. The server disables outbound networking, waits for readiness, sends one render request, reads the MP4, signals the process to stop and checks shutdown. The complete response is buffered. Keep this path for bounded clips.

## Get Cloudflare counters

Use an Analytics Read token in `CLOUDFLARE_API_TOKEN`. Set `CLOUDFLARE_ACCOUNT_ID` and `SARDINE_APPLICATION_ID`. Find the latter with `cf containers applications list`. These credentials are separate from the render token. Run the following after provider telemetry appears.

```sh
npm run lab:usage -- out/cloud
npm run lab:usage -- out/cloud4
npm run lab:report
```

[usage.ts](usage.ts) groups Cloudflare usage by sample, film, tier and placement. It rejects incomplete usage and duplicate placements. Repeat the query after a delay if counters are still arriving. This does not start another render. Check `cloudflare.prices` before using the calculator for a new billing period. The rates are USD per vCPU-second, GiB-second of memory and GB-second of disk. It reports gross Container compute before monthly allowances.

[report.ts](report.ts) also needs `out/native` and `out/hosted`. To produce the hosted dataset, set `SARDINE_LAB_URL` to your public lab origin and run `npm run lab:browser -- "$SARDINE_LAB_URL"` against the same deployed revision. The script writes `out/results.csv` and `out/results.json`. It verifies sample IDs and price arithmetic, compares file hashes, then decodes and compares mismatching pairs.

## Licenses

Sardine's code is MIT. The static build includes the MPL 2.0 license for [Mediabunny 1.66.8](https://www.npmjs.com/package/mediabunny/v/1.66.8). Obtain the upstream source from the package or [project](https://github.com/Vanilagy/mediabunny). Check the licenses of FFmpeg, x264, the fonts and the container base image before redistributing binaries.
