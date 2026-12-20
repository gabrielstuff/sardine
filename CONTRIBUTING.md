# Contribute to Sardine

Use a separate branch. Keep changes small enough to test on their own. Avoid adding account IDs, secrets, production hosts, personal recordings or generated movies to the source tree.

## Check the free Studio

Install Node 26 and desktop Chrome. For the full release checks, install rustup, FFmpeg and ffprobe. Rustup reads the pinned toolchain and installs the WebAssembly target. Update shared contracts in `renderer/src/lib.rs` and the pixel kernel in `renderer/src/pixel.rs`. Run `npm run generate` after either change and commit the generated TypeScript files. The default Studio deployment uses the committed files. Run these commands from a new checkout.

```sh
npm ci
npm run lab:dev
```

Open the printed local URL. Try a short sentence, a collage and a video you can read. Stop the development server and run `npm run studio:verify`. This builds the site without Docker or Cloudflare credentials. It checks that the default Cloudflare build contains only the static Studio files, compares those files with the ZIP build, tests both the lab and Studio, then plays an export at each configured size. The command uses Chrome through Playwright. Set `CHROME_CHANNEL` for another compatible installation.

Studio is a Nuxt 5 alpha application with Nuxt UI. Run `npm ci` at the repository root. The local `file:studio` dependency keeps the Cloudflare CLI entry point at the root and installs the UI with the same lockfile. The root Vite+ build packages the static Nuxt client and the separate render lab. The browser only needs an encoder when exporting.

## Where to make changes

| Change                                  | Entry point                                                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Formats, timing and limits              | [Shared settings](sardine.config.json)                                                               |
| Brief interpretation and layout         | [Studio planner](lab/domain/studio.ts) and [painter](lab/domain/studio-painter.ts)                   |
| Reference cuts and colour estimates     | [Edit analysis](lab/domain/edit.ts)                                                                  |
| Saved settings and original photo order | [Project reader](lab/domain/project.ts)                                                              |
| Browser input and export                | [Studio controls](studio/app/components/FilmStudio.vue) and [MP4 encoder](lab/browser/encode-mp4.ts) |
| Public package                          | [Public file list](scripts/studio-site.ts) and [packaging](scripts/package-studio.ts)                |
| Additional demo scenes                  | [Scene guide](lab/README.md#add-or-remove-a-scene)                                                   |
| Agent rendering and MCP                 | [Agent guide](agent/README.md)                                                                       |

Use the same domain functions for the UI and agent when both can use the feature. Keep browser APIs out of domain modules. When a renderer change affects cached server frames, update the corresponding revision in the shared settings. If a browser dependency changes, check its licence and include required notices in the package.

## Check the complete toolkit

Use Docker and FFmpeg with libx264 and ffprobe for the server tests. Start from the root after `npm ci`.

```sh
npm ci --prefix agent
npm ci --prefix lab
npm run check
npm run test:shorts
npm run test:shorts:browser
npm test -- --run
npm run importer:build
npm run agent:smoke
npm run agent:build
```

Add regression tests for changed behaviour. For visible changes, compare exported frames at transitions, on wide screens and in portrait. Include the tested browser, device, dimensions and known limits in the pull request. Separate measured performance from estimates. You can submit a contribution without deploying it.

## Privacy and release checks

Keep credentials in ignored files. Inspect `git diff --cached` before committing. For defects, share a small synthetic example and the exact steps to reproduce it. Remove signed URLs, private footage and access tokens from reports. Do not expose a paid render API with a shared public token. The production release command is for maintainers with existing infrastructure. The [public hosting guide](README.md#host-studio-on-cloudflare) covers independent installations.
