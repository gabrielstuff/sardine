# What makes a video factory fast?

This study covers the landscape editor. See the [portrait benchmarks](benchmarks.md) for measured Cloudflare Container use and browser exports.

A factory usually makes a family of movies. Take 100 product launches, each with a common intro, seven common demonstrations and a personal end card. The 900 shot placements contain 108 distinct shots. With independent shots, the encoder can skip 792 placements. If every shot is personal, that saving disappears. Measure both cases.

## Local results

On 19 December 2026 I ran `npm run bench -- --unique` with the Cloudflare development server, local R2 simulation and four Docker encoders. The host was an Apple M1 Pro with eight CPUs available to Docker. The image was Linux amd64. New inputs had fresh labels. The containers could already be running. This was one run, with other local checks overlapping part of it.

| Edit                             | Duration | Shots encoded | Time to MP4 path | Download to disk |
| -------------------------------- | -------: | ------------: | ---------------: | ---------------: |
| 140 distinct motion cards        |    420 s |           140 |        82,427 ms |           581 ms |
| Reverse those 140 cards          |    420 s |             0 |           305 ms |           369 ms |
| Six new motion cards repeated    |    420 s |             6 |         3,946 ms |           105 ms |
| Change one placement in that cut |    420 s |             1 |         1,341 ms |           140 ms |
| Reverse the changed cut          |    420 s |             0 |            27 ms |           106 ms |
| Reuse six cached cards           |    420 s |             0 |            20 ms |           116 ms |
| Reuse six cached cards           |    120 s |             0 |            22 ms |            36 ms |
| Reuse six cached cards           |     25 s |             0 |            21 ms |            22 ms |

Each long timeline contains 140 three-second shots and 12,600 video samples. All cards use the same motion template. Distinct cards have different labels. The benchmark excludes audio and client uploads. The 140-source MP4 was 37,066,448 bytes. Its R2 movie index was 87,027 bytes, in addition to the stored encoded media and source indexes. The first and cached six-source files matched byte for byte. FFmpeg decoded both distinct-card timelines without errors.

The earlier implementation wrote raw frames to temporary files. Its distinct-card run took 79,123 ms and the reverse took 130 ms. Piping frames removed up to 332 MB of temporary writes per card. The runs used different input hashes and machine loads, so the timings do not establish a speed gain from that change.

These are local observations for a simple 720p graphic template. They do not predict deployed throughput, a general HTML render or a speedup over HyperFrames. The repeatable result is the number of encoder jobs avoided. The separate `npm run verify` check compares 210 decoded frame positions, audio across uneven cuts, HTTP ranges and concurrent requests for the same title.

## How Sardine makes a cut

1. A Worker validates the timeline. The [asset identity function](../src/domain/asset-identity.ts) hashes the renderer revision, relevant encoding settings and source bytes. Title bytes include the label, title, resolved palette colors and motion length. Position and display duration belong to the edit.
2. On a cache miss the Worker chooses one of four named Durable Objects by hash. Each one queues work, rechecks R2 and starts a network-isolated FFmpeg Container on demand. A completed asset has an immutable media object and a separate index. Concurrent identical requests converge on the same encoder. A lost response can be retried.
3. The Worker builds an ordinary progressive MP4 header. It interleaves video and one continuous soundtrack at cut boundaries. It saves the header and an ordered list of R2 byte ranges. No final encoder reads all the footage. The movie ID covers both the header and the referenced bytes through their hashes.
4. A player or downloader asks for part or all of the MP4. The Worker maps that request to the header and only the overlapping ranges. A request can reuse up to 4 MiB of repeated media in memory. An [R2 range read](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) supplies each other extent. A [fixed-length stream](https://developers.cloudflare.com/workers/runtime-apis/streams/transformstream/) preserves the HTTP length without buffering the movie.

The important constraint is independent decoding. Each input starts on an IDR picture, uses the same video sample description and has no B-frames. The linker can cut the end at any picture. Starting in the middle needs a new keyframe or a different decode plan. A still needs one encoded picture with a longer duration. The [sample tables](https://developer.apple.com/documentation/quicktime-file-format/sample_atoms) carry the sizes, offsets, times and sync points.

The movie clock uses 48,000 ticks per second. A picture at 30 fps lasts 1,600 ticks. AAC packets contain 1,024 samples. The encoder delay is removed once by an edit list. The linker rounds cumulative cut times to packet boundaries and trims the last duration. Independent audio encodes per shot would introduce a new delay at each cut.

## What already exists

| Prior work                                                                                                                                                                                                                   | Implication                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [HeyGen template](https://github.com/heygen-com/hyperframes-cloudflare-template) and [maintainer response on issue 350](https://github.com/heygen-com/hyperframes/issues/350#issuecomment-4339964894)                        | A Worker can already send an HTML composition to Chromium and FFmpeg in a Container. Its nine-second sample on a six-vCPU host cannot predict our seven-minute job.                                                       |
| [Producer distributed API](https://github.com/heygen-com/hyperframes/blob/main/packages/producer/README.md)                                                                                                                  | For a future HTML adapter, start with `planV2WithPublisher`, `renderChunkV2` and `assembleV2`. Preserve the reference renderer's capture checks. Treat an opaque composition as one dependency until isolation is proven. |
| [Distributed Remotion on Cloudflare](https://github.com/odysseaspapadimas/cloudflare-remotion-example)                                                                                                                       | Another project already splits frames across Containers and collects artifacts in R2. Parallel dispatch alone offers little distinction.                                                                                  |
| [Cloudflare Streamline](https://blog.cloudflare.com/streamline/)                                                                                                                                                             | A useful model for long-running media sessions and processing live inputs. Sardine addresses repeatable edits to recorded content.                                                                                        |
| [Video Assembly Kit](https://github.com/edusouzamarques/video-assembly-kit) and [virtual video files at scale](https://atscaleconference.com/virtual-video-files-at-scale-seamlessly-processing-billions-of-videos-per-day/) | Content-addressed edits and virtual media files both have precedent. The useful combination here is a small self-hosted Worker that can publish a regular seekable MP4 from reusable shots.                               |

I found no official HyperFrames distributed Cloudflare adapter in the [deployment guide](https://github.com/heygen-com/hyperframes/blob/main/docs/deploy/overview.mdx) or the issues searched. Third-party implementations may exist. This prototype does not run HyperFrames. Its card template, input footage and audio exercise a narrower media contract.

## Cloudflare constraints and cost

- [Container limits](https://developers.cloudflare.com/containers/platform/limits/) list 4 vCPU and 12 GiB per instance and 15,000 concurrent vCPUs per account as adjustable defaults. Capacity and startup latency need measurement. This prototype uses four named `standard-2` instances at most.
- The 100 MiB default applies to each outbound HTTP request body through the Container outbound handler. Sardine has the Worker and Durable Objects use R2 bindings. A large final file never crosses that upload boundary. The 16 MiB asset ceiling is our prototype's memory guard.
- [Workflow limits](https://developers.cloudflare.com/workflows/reference/limits/) place a 1 MiB cap on non-stream step results. If jobs need to survive client disconnects, persist one workflow per movie and pass IDs. Current execution stays attached to the request.
- [Container prices](https://developers.cloudflare.com/containers/platform/pricing/) bill active CPU and provisioned memory and disk until sleep. At the listed marginal rates, four standard-2 instances active for 60 seconds with one full CPU each, then idle for 20 seconds each, would cost about $0.0099 for Containers alone. Calculation in USD is `240 × 0.000020 + 320 × (6 × 0.0000025 + 12 × 0.00000007)`. This hypothetical excludes plan fees, included usage, Workers, Durable Objects, network and storage.
- Virtual delivery moves work to reads. At [R2 Standard rates](https://developers.cloudflare.com/r2/pricing/), 141 reads for a full silent 140-shot download cost about $0.000051 before allowances. Repeated ranges, audio and retries change that count. If a million people request the same movie, compare storing a finished copy once against repeated assembly. Keep rare variants virtual.

## Where to invest next

1. **Benchmark real projects on an isolated account.** Compare a single renderer, four bounded encoders and adaptive concurrency on the same inputs. Include a talking head with captions, heavy animation, a translated campaign and a fully unique cut. Record cold and warm p50/p95 time to first playable bytes, full download, active CPU seconds, provisioned seconds, storage operations and failures. Compare decoded frames, seek results and audio timing with a reference.
2. **Compile the differences.** For a localized end card, translate and redraw only that card. Keep speech or music independent of pixels. For dissolves, render a short overlap with handles from both neighbors. Bake the whole scene when a shader, random seed, global clock or audio-reactive effect crosses a cut. A [HyperFrames transition investigation](https://github.com/heygen-com/hyperframes/issues/677) illustrates how much the capture path matters.
3. **Dispatch by missing work.** Measure startup and encode times per template. Add another instance only when the predicted critical path saved exceeds startup and transfer time inside the job budget. Hash routing can leave one lane busy. Try a shared queue with leases before speculative duplicates. A seven-minute hold can need one picture while a short shader can need many workers.
4. **Avoid repeated imports.** Index compatible source MP4s directly after proving codec, timestamps, offsets and keyframes. Copy unchanged GOPs and encode only cut boundaries. Interleave smaller audio/video blocks for long shots. Keep a conventional export path for editors, social platforms and high-traffic playback.

Before public multi-user hosting, add tenant-scoped IDs and authorization, media validation and isolation, cost ceilings, retention with reachability checks, and durable cancellation. Never run arbitrary submitted code inside a shared encoder.
