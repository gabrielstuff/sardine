# How much does a Short cost?

**Start in the [browser](https://sardine-lab.echo-null.workers.dev).** You can render all six examples without an account. The browser drew all 360 frames and encoded the music in 2.32–4.50 seconds per film on the test Mac. Cloudflare served the app. No render request or movie upload left the browser. [Static asset requests are free](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Your device supplies the compute.

**For unattended Cloudflare exports, start with one standard-4 per video.** It finished five films faster than playback, including the transfer. The moving city took 21.66 seconds. The six movies took 27.81 seconds from the first request to the last download in two groups of three. Measured Container resources for all six cost about **$0.00396 before allowances**. [Workers Paid](https://developers.cloudflare.com/containers/platform/pricing/) starts at $5/month and includes some Container usage. A computer that you already operate can run the Node command without a Cloudflare plan.

![One frame from each of the six portrait films](samples.png)

## Results for 19 December 2026

Each film is an original 12-second animation with synthesized music, 1080 × 1920 pixels, 30 fps, H.264 and 48 kHz AAC. The [ten reference Shorts](shorts.md#what-the-references-require) informed the formats. Only the data story uses their durations. All images and audio come from [JavaScript](../lab/films.mjs).

Each cell in the time columns shows **render seconds**. The two USD columns use the Cloudflare resource counters for that film. Click any film to render it yourself.

| Example                                                             | Chrome | Node on Mac | 1 vCPU |      USD | 4 vCPU |      USD | 4 vCPU with download | Server MP4 |
| ------------------------------------------------------------------- | -----: | ----------: | -----: | -------: | -----: | -------: | -------------------: | ---------: |
| [City route](https://sardine-lab.echo-null.workers.dev/#metro)      |   4.50 |       14.24 |  36.83 | 0.001349 |  19.69 | 0.001411 |              21.66 s |    9.78 MB |
| [Data story](https://sardine-lab.echo-null.workers.dev/#data)       |   2.37 |        2.10 |  11.73 | 0.000447 |   4.51 | 0.000444 |               5.73 s |    0.76 MB |
| [Pixel dive](https://sardine-lab.echo-null.workers.dev/#reef)       |   2.32 |        5.94 |  19.88 | 0.000741 |   7.56 | 0.000669 |               8.97 s |    2.80 MB |
| [Engine cutaway](https://sardine-lab.echo-null.workers.dev/#engine) |   2.35 |        2.24 |  13.90 | 0.000524 |   5.00 | 0.000488 |               6.14 s |    1.67 MB |
| [Kinetic type](https://sardine-lab.echo-null.workers.dev/#type)     |   2.34 |        1.89 |  12.97 | 0.000490 |   4.64 | 0.000463 |               5.65 s |    1.17 MB |
| [Signal diagram](https://sardine-lab.echo-null.workers.dev/#sound)  |   2.37 |        1.99 |  12.59 | 0.000478 |   4.78 | 0.000478 |               5.94 s |    1.49 MB |

[Download CSV](results.csv) · [Read JSON](results.json) · [Inspect all 26 server runs](allocations.json) · [Repeat the tests](../lab/README.md)

Render time starts before music generation and ends when the MP4 is ready. The download column includes the full client request, startup, shutdown and network transfer. Server sizes use decimal MB. The browser produced different files. Its city movie used 16.59 MB. Browser performance depends on codecs, hardware and system load.

## What changes the bill?

[Cloudflare's Container rates](https://developers.cloudflare.com/containers/platform/pricing/) charge for active CPU and provisioned memory and disk while running. The [usage collector](../lab/usage.mjs) reads [Cloudflare GraphQL counters](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-container-metrics/) after shutdown. It matches the film, size and sample ID and checks for a single placement. It rejects missing or partial records. Allow several minutes for telemetry to arrive.

| Size                | Sum of render seconds | Active vCPU-s | GiB-s memory | GB-s disk |  Gross USD |
| ------------------- | --------------------: | ------------: | -----------: | --------: | ---------: |
| standard-2 · 1 vCPU |               107.900 |        112.29 |      675.174 | 1,350.348 | 0.00402826 |
| standard-4 · 4 vCPU |                46.171 |        118.53 |      605.508 | 1,009.180 | 0.00395501 |

The four-core run used 5.6% more CPU time. Shorter allocations saved enough memory and disk time to offset that increase. The sum of render times fell by 57%. The 1.8% price difference is too small to use as a general rule. The city alone cost more on four cores.

**Shut down promptly.** A standard-4 left running for ten extra minutes reserves 12 GiB and 20 GB throughout. At list rates that adds $0.01884 for memory and disk alone, nearly five times the cost of this entire six-film run. The Worker reads the short MP4, signals the process and waits for exit before sending the file to the client.

### Monthly estimate

Use the average resource use of the six films in equal proportions. Multiply each resource by the number of films. Apply each allowance once per account. The first limit reached here is memory, near 800 films on standard-2 or 892 on standard-4. These projections assume the full allowance is available and the same workload repeats.

| Films per month | Local or browser, Cloudflare render compute | standard-2 with plan | standard-4 with plan |
| --------------: | ------------------------------------------: | -------------------: | -------------------: |
|             100 |                                          $0 |                $5.00 |                $5.00 |
|           1,000 |                                          $0 |                $5.06 |                $5.03 |
|          10,000 |                                          $0 |               $10.99 |               $10.87 |

```js
const monthlyUsd =
	5 +
	Math.max(0, cpuSeconds - 22500) * 0.00002 +
	Math.max(0, gibSeconds - 90000) * 0.0000025 +
	Math.max(0, gbSeconds - 720000) * 0.00000007;
```

These totals include the plan and Container compute only. Workers, Durable Objects, logs, network transfer and storage have separate quotas. The tests returned MP4s directly and used no R2 storage. Estimates exclude hardware, electricity, AI, narration, taxes and distribution. The observed account usage fit inside the paid Container allowances at test time. The estimated incremental Container charge was $0. Only an invoice can confirm final charges.

### All test traffic

| Stage       | Placements |  Gross USD | Included in the comparison               |
| ----------- | ---------: | ---------: | ---------------------------------------- |
| Pilot       |         12 | 0.00753551 | No. Termination required a forced stop.  |
| Size checks |          2 | 0.00086273 | No. An old instance still used one core. |
| Final       |         12 | 0.00798327 | Yes. Verified sizes and clean exits.     |
| Total       |         26 | 0.01638152 | All measured Container compute           |

## Evidence and limits

- Each cell uses one final export. The final cloud runs overlapped between 14:49:48 and 14:51:09 UTC. The one-core signal test ran separately. Sums of individual render times exclude startup and can exceed batch time. The first pilot group took 9.8–10.3 seconds to become ready. Final starts ranged from 0.57 to 5.71 seconds.
- Browser tests used Chrome 159 on an Apple M1 Pro. Playwright checked preview, MP4 and JSON downloads, network requests and a 390-pixel viewport. This checks page layout only on a simulated phone. Local Node 26 and Cloudflare's Linux Node 24 image used [Skia through @napi-rs/canvas](https://github.com/Brooooooklyn/canvas) and FFmpeg x264 at CRF 18 with two encoding threads. Browser and server fonts, compression and file sizes differ.
- FFmpeg decoded all 24 outputs. [Verification](../lab/verify.mjs) checks the frame count, timestamps, format, audio level and eight sampled pictures against the original drawing functions. Video duration was 12 seconds. Browser audio had a 31 ms tail. Server audio lasted 12 seconds.
- Five of six cloud pairs matched byte for byte. The pixel dive differed in three frames by at most one 8-bit channel level. Decoded sound matched. The [comparison script](../lab/report.mjs) records these differences and SHA-256 digests.
- The lab accepts trusted scenes only and buffers short outputs in memory. It runs separate films concurrently. It does not split a single film across machines. These results cannot predict full-length, photorealistic, browser-DOM or footage-heavy projects. The separate [editing prototype](design.md) tests reuse of encoded shots.

## Other renderers

[Remotion's browser renderer](https://www.remotion.dev/docs/client-side-rendering/) also uses WebCodecs and [Mediabunny](https://mediabunny.dev/guide/media-sources). Sardine uses the canvas and audio sources directly. For automation, one JavaScript drawing function runs locally or inside a Container without a browser process. The [four-stroke demonstration](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/engine-thermodynamic-analysis/) illustrates the engine cycle at a reduced speed.

| Published example                                                                                |            Compute USD | Workload                                                         |
| ------------------------------------------------------------------------------------------------ | ---------------------: | ---------------------------------------------------------------- |
| [HyperFrames Cloudflare template](https://github.com/heygen-com/hyperframes-cloudflare-template) |            about 0.008 | 70 seconds of standard-4 rendering time with Chromium and FFmpeg |
| [Remotion Lambda](https://www.remotion.dev/docs/lambda/cost-example)                             | 0.017 warm, 0.021 cold | One minute of source video in the same S3 bucket                 |

These are vendor examples. Neither engine ran the six Sardine scenes in this test. Differences in content, codec settings and duration prevent a cost ranking. Check [Remotion licensing](https://www.remotion.dev/pricing) separately.
