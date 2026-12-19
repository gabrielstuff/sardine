# Ten Shorts. Two giants.

This study covers the earlier caption editor and its cost model. The [six new films](benchmarks.md) use JavaScript and include measured Cloudflare usage.

Eight of the ten examples last less than a minute. Their median across all ten is 40.881 seconds. The two longest run for 211.902 seconds of the 496.190-second total, or 42.7%. These are playback durations. They tell us nothing about audience retention or CPU use.

[The example](../examples/shorts/cut.json) turns those numbers into an original 18-second film. Ten animated fish become a ranking, then a percentage. All drawings and sound are generated locally. No YouTube picture, audio or caption enters the file.

## How to try the editor

Open the generated `out/clean.html` in a recent Chromium browser. Press Play. Select a timestamp to seek. Save the MP4, change caption five, then save again. The green sections show what the next export can reuse. Save JSON to keep edits after closing the tab. VTT saves the caption track separately. The editor works with the bundled example only.

To generate it from source, use Python 3.12, Node 26, FFmpeg with libx264, and ffprobe. The example uses Arial Bold and Menlo on macOS, or DejaVu Sans Bold and DejaVu Sans Mono in the standard Debian font directory. The following commands run from the project root.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install Pillow==10.4.0 numpy==2.1.2
python examples/shorts/render.py
python examples/shorts/render.py --studio
python examples/shorts/verify.py
```

- The first render produces `out/ten-shorts.mp4` with permanent captions. The second produces a clean MP4, WebVTT subtitles and a standalone HTML file. Use `--sidecar` for just the clean video and subtitles.
- Use `python examples/shorts/render.py --cut path/to/cut.json --output out/edited.mp4` to apply a saved edit. Node links the encoded blocks and a continuous audio track. No Docker engine, Worker, API key or npm install is needed here.
- The example expects ten durations and two above 100 seconds. Caption starts are increasing frame numbers between 0 and 539. Each caption lasts until the next start. Use up to 38 printable characters per line. The agent can change times in JSON. A browser editor session changes text only.
- Browser export requires [WebCodecs](https://developer.mozilla.org/en-US/docs/Web/API/VideoEncoder) with H.264 decode and encode support. For unsupported setups, save JSON and use the local command. Browser typography and compression can differ from Python. The browser decodes and recompresses a prepared source with each new caption. It always starts from the clean picture.

## What the references require

I sampled the pictures at several times in each Short and read player durations. Times below are approximate. These observations describe what appears on screen. They do not identify the creators' tools or analyze the audio.

| Short                                                             | Sampled visual change                                                                                           | Implication for Sardine                                             |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| [01 · 103.4 s](https://www.youtube.com/watch?v=xgYJA5qzUhI&t=43s) | City route at 11.4 s, underground path at 43.4 s, food panel at 80.6 s                                          | Cache a costly camera pass. Keep map labels and photos editable.    |
| [02 · 41.7 s](https://www.youtube.com/watch?v=9VmLaIXQC4Q&t=24s)  | Presenter beneath step cards at 11.7 s, then a line chart at 24.2 s                                             | Give footage, data displays and highlighted words their own clocks. |
| [03 · 40.1 s](https://www.youtube.com/watch?v=A6_b5YzB2G8&t=23s)  | A landscape dashboard at 23.2 s gives way to map points at 35.3 s inside a portrait frame                       | Keep the surrounding title layout while swapping the central view.  |
| [04 · 108.5 s](https://www.youtube.com/watch?v=jFdi6qtCE3U&t=30s) | Large opening word, numbered rules at 30.4 s, command at 95.5 s                                                 | Make a reusable sequence of text, evidence and conclusion.          |
| [05 · 34.8 s](https://www.youtube.com/watch?v=TpsZ5Kt-ESY&t=20s)  | Pixel presenter below a volcano cutaway at 20.2 s and chart at 30.6 s                                           | Reuse a character loop across demonstrations.                       |
| [06 · 35.8 s](https://www.youtube.com/watch?v=TdNsATdHhtk&t=10s)  | Keyboard key and waveform around 10 s, speech model diagram at 20.8 s                                           | Drive connected shapes from timed events.                           |
| [07 · 57.1 s](https://www.youtube.com/watch?v=mVSxfMDwPLQ&t=33s)  | Tilted terminal, comparison at 33.1 s, orbit at 50.3 s                                                          | Separate screen contents from camera transforms.                    |
| [08 · 5.9 s](https://www.youtube.com/watch?v=wd6cd6UcuuM&t=3s)    | Pixel bulb and diagram at 3.4 s, real footage by 5.2 s                                                          | Support a direct cut between drawn and recorded material.           |
| [09 · 24.0 s](https://www.youtube.com/watch?v=whIYZ56PZeY&t=6s)   | Arm at 0.5 s, tissue detail at 6.7 and 13.9 s, exterior again at 21.1 s                                         | Preserve pose and camera position while revealing layers.           |
| [10 · 44.8 s](https://www.youtube.com/watch?v=L1-v4y00ePc&t=16s)  | Picture changed between 16.6 and 17.2 s. The caption stayed. By 17.9 s the caption changed over the same scene. | Time captions separately from picture cuts.                         |

## The experiment

Clip 10 suggests a test. Can an agent revise one sentence without redoing the film? This example puts the second caption across frames 57–126. It crosses a scene change at frame 120 and touches three independently encoded two-second blocks. Caption five covers exactly one block. The encoder receives only the caption events visible inside each block. Audio runs continuously.

One run on an Apple M1 Pro, 720 × 1280, 30 fps. Times cover the render function through MP4 assembly. The browser timer starts after the HTML and prepared picture are loaded and ends at the download request. Python timings exclude process startup. This is a local example with one template.

| Operation                 |            Python video blocks | Browser video blocks | Verified result                                          |
| ------------------------- | -----------------------------: | -------------------: | -------------------------------------------------------- |
| First export              |         9 plus music in 6.04 s |          9 in 2.06 s | 540 pictures, H.264 and AAC, 18 s                        |
| Change caption five       |                    1 in 0.67 s |          1 in 0.25 s | Only frames 240–299 differ. Decoded sound matches.       |
| Change the second caption |                    3 in 1.58 s |                    — | Pictures at 119 and 120 change. Frames 180 onward match. |
| Repeat unchanged          |                    0 in 0.14 s |                    0 | Identical file bytes within each renderer                |
| Change separate subtitles | 0 in 0.14 s after clean render |            0 for VTT | Same clean video, new text                               |

To verify the browser independently, export the original, replace caption five with “Only two exceed 100 seconds.” and export again. Run `python examples/shorts/verify.py --browser first.mp4 edit.mp4`. FFmpeg decodes both files and compares every frame and the entire audio track. The browser holds the last variant of each block in memory until reload. The Python cache lives beside the output. Changing the video data currently invalidates all picture blocks.

## Which Cloudflare plan?

**For beginners, start with the static editor.** The 2.2 MiB page includes the prepared film and the rendering code. [Worker static assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) allow 25 MiB per file and free static requests. The browser renders the captioned MP4. An uploaded page exposes its embedded media, so publish only material you can share. A larger project should load media separately. Running a server encoder while every device is offline requires separate compute.

Only put the generated page in the static directory. The commands below check the bundle without publishing. This project also has a separate paid Container configuration at the repository root.

```sh
mkdir -p out/site
cp out/clean.html out/site/index.html
(cd out && wrangler deploy --name sardine-studio --compatibility-date 2026-06-01 --assets ./site --dry-run)
```

**For unattended jobs on Cloudflare, budget from $5/month.** [Containers](https://developers.cloudflare.com/containers/platform/pricing/) require Workers Paid. The [Worker implementation](design.md) currently handles landscape imports and titles. This portrait study runs locally and in the browser. Both use the same MP4 linker. The study has no deployed Cloudflare timing or bill.

### Render costs in USD

| Path                                                                                       | Example                                  | What it covers                                                                                                                           |
| ------------------------------------------------------------------------------------------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Sardine in a browser                                                                       | $0 Cloudflare compute                    | This local test uses the user's machine and a prebuilt source.                                                                           |
| [HyperFrames on Cloudflare](https://github.com/heygen-com/hyperframes-cloudflare-template) | About $0.008                             | HeyGen's example uses 70 seconds of standard-4 runtime. Film duration and server time are different quantities.                          |
| [Remotion Lambda](https://www.remotion.dev/docs/lambda/cost-example)                       | $0.017 warm, $0.021 cold                 | Their one-minute same-bucket source video example in us-east-1. Check [Remotion licensing](https://www.remotion.dev/pricing) separately. |
| Sardine on Cloudflare                                                                      | $0.00283–$0.01130 in the scenarios below | Modeled Container use. Platform counters for this film have not been measured.                                                           |

These examples use different workloads. They cannot establish a winner. HyperFrames and eligible Remotion users can also render locally. AI, voice generation, stock media, hardware, electricity, taxes and distribution are outside the comparison.

[Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) includes 22,500 vCPU-seconds, 90,000 GiB-seconds of memory and 720,000 GB-seconds of disk for Containers each month. Subtract each allowance once per account. Multiply positive remainders by $0.000020, $0.0000025 and $0.00000007 respectively. Add $5 once. Actual invoices can also include Worker, Durable Object, R2 and network charges.

| Hypothetical use per export                                | Marginal after allowances | Exports inside all three allowances | Monthly cost for 1,000 |
| ---------------------------------------------------------- | ------------------------: | ----------------------------------: | ---------------------: |
| 1 standard-2, 70 active CPU seconds, 20 s idle             |                  $0.00283 |                                 166 |                  $7.10 |
| 4 standard-2, 17.5 active CPU seconds each, 20 s idle each |                  $0.00378 |                                 100 |                  $8.05 |
| 4 standard-2, 70 active CPU seconds each, 20 s idle each   |                  $0.01130 |                                  41 |                 $15.58 |
| 1 standard-4, four full CPUs for 70 s, no idle             |                  $0.00780 |                                  80 |                 $12.07 |

A standard-2 supplies one vCPU, 6 GiB and 12 GB. The first two rows assume equal CPU work, perfect partitioning and isolated jobs. Four machines incur four idle periods. Batches that reuse warm containers can cost less. The last row reproduces the order of magnitude of HeyGen's example. No row predicts this Short's cloud runtime.

## Product direction

1. **Start with timed facts.** An agent supplies a source, a value, a unit, a comparison and a narration cue. Compute chart geometry, labels and spoken numbers from that same value. Use the same evidence in a dashboard, a pixel story or a map.
2. **Make changes cheap.** Attach text to narration markers. Keep video, overlays, camera and sound separate during review. A longer translation may shift later cues. Recompute the affected intervals including transition overlap. Merge captions into pixels only for platforms that require it.
3. **Dispatch only missing work.** A browser can finish an export while the editor is open. An unattended queue can use the same recipe with trusted renderers. Send expensive HTML or 3D scenes to their own renderer and preserve the result for subsequent captions. New footage and global camera changes still require new work.
4. **Benchmark matched inputs.** Compare first export, text correction, language change and full redesign on identical footage at 1080 × 1920. Measure active vCPU time, provisioned time, cold starts, upload, download, quality and sound sync. Limit concurrent jobs until extra capacity saves more time than it spends starting up.
