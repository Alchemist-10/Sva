# Visual assets pipeline: animated 2D Ayu and generated landing page

Date: 2026-12-10. Hardware for local measurements: Apple M1 Pro, macOS arm64, Blender 5.2.3 LTS, ffmpeg 9.1.

## Question

How can coding agents (no human designer, no GUI tools) produce (1) an animated 2D Ayu companion for the app and (2) a heavy, striking landing page with generated assets including Blender renders, fully automated and reproducible?

## Short answer

- Ayu in-app: do not adopt a new animation runtime. `apps/web/components/ayu/AyuAvatar.tsx` plus its CSS module is already hand-authored SVG with CSS keyframes and 7 states (idle, listening, thinking, speaking, happy, sleeping, error), gated by `prefers-reduced-motion: no-preference`, with zero dependencies. Keep it. Add one thing: a `--level` CSS custom property (0..1) written from an `AnalyserNode` so the mouth and gills follow mic and TTS amplitude. Add one calm `concerned` state for urgent guidance. Cost: about 0 KB of new bundle.
- Lottie, Rive and Motion are all worse fits for this specific need. dotLottie ships a WASM engine of about 500 KB compressed. Rive's lite runtime is about 220 KB compressed (per Rive's size table) and the agent-authoring path (Rive CLI, RML text to `.riv`) is new with unclear watermark and signing terms for local builds. Motion adds 5 to 43 KB for springs that CSS already approximates.
- Blender: pin Blender 5.2.3 LTS (supported until July 2028). Headless `Blender -b --factory-startup -P script.py` verified working here for both EEVEE and Cycles on an M-series Mac, plus GLB export. Render stills and a short turntable locally on the Mac (EEVEE: about 0.55 s per 1280x720 frame for a trivial toon scene), commit only small optimized outputs.
- CI: do not render final assets on GitHub runners. Use CI for a low-res smoke render (Cycles CPU, few samples) and a "inputs hash matches committed outputs" staleness check. EEVEE on a GPU-less Linux runner is possible via Mesa software GL but is reported slow (99 s vs 48 s Cycles for one 960x540 test frame) and I could not verify it on a real Actions runner.
- Landing page: stay in the existing Astro site (`site/`, Astro 7, GSAP 3.15 already installed). Hero is a pre-rendered Blender video (WebM/MP4, under 700 KB) with an AVIF poster, plus CSS scroll-driven animations (now Baseline 2026). Skip three.js / react-three-fiber for 1.0; "heavy" should come from renders, not runtime 3D, to protect LCP on low-end Android.
- GSAP is free including all former paid plugins (ScrollTrigger, SplitText, MorphSVG) under the "no charge" Standard License, so it can be used if CSS scroll timelines fall short.
- Generative-AI raster images: use sparingly (textures, backgrounds), never for Ayu itself. Licensing for model outputs is unsettled or account-dependent; procedural SVG and Blender renders keep ownership clean.
- Binaries: commit only small final outputs (target under 3 MB total) in normal git; large masters go to GitHub Release assets (2 GiB per file, no total cap) not Git LFS (10 GiB free quota shared with bandwidth).

## 1. Animated 2D Ayu in the app

### What exists (verified by reading the repo)

- `AyuAvatar.tsx`: single `<svg viewBox="0 0 120 120">` with grouped parts (`float`, `character`, `gillsL/R`, `eyes*`, `brows`, `smile/worry/grin/mouthOpen`, `sweat`, `dots`, `z`). State is a `data-state` attribute; CSS in `AyuAvatar.module.css` (272 lines) toggles part opacity and runs keyframes.
- Reduced motion: all keyframe animations live inside `@media (prefers-reduced-motion: no-preference)`; static pose changes remain under reduced motion. Good default.
- Gap versus the requested states: no mic-level reaction, mouth is a fixed 0.42 s loop (`talk`), no urgent/concerned state distinct from `error` (error shows a sweat bead, which may read as alarm; `DESIGN.md` wants calm).
- `apps/web/package.json` has no animation library (no motion, lottie, rive, three).

### Option comparison

| Option | Agent can author without GUI? | Runtime cost | Audio-driven mouth | Verdict |
| --- | --- | --- | --- | --- |
| Hand-authored SVG + CSS/WAAPI (current) | Yes, plain text | 0 KB | Yes, via CSS variable | Recommended |
| Motion 15.0.2 (framer-motion successor, MIT) | Yes, code | LazyMotion about 4.6 to 5 KB (official), full `motion` component about 34 to 43 KB, vanilla `animate()` about 3.8 KB (third-party figure) | Yes, via motion values | Only if real spring physics are wanted later |
| Lottie JSON (lottie-web 5.13.0, MIT) | Yes in principle: format is JSON, documented in LottieFiles lottie-docs ("Lottie from Scratch"); python-lottie 0.7.2 builds files from Python but is AGPL-3.0+ and last released 2025-05-01 | lottie-web size not verified | No native amplitude input; would need segment hopping | Reject: hand-writing bezier keyframes for 7 states is worse than the SVG we already have |
| dotLottie (`@lottiefiles/dotlottie-web` 0.83.2, MIT) | Same JSON authoring problem; v2 state machines with input values are in the format | WASM engine about 500 KB compressed, fetched from CDN on first player (README 0.81.0) | Possible via state machine numeric input | Reject: weight and CDN fetch conflict with offline PWA shell and "no hidden external requests" |
| Rive (`@rive-app/canvas-lite` 2.58.0, MIT; runtime repo MIT) | Newly yes: Rive CLI builds `.riv` from RML text (scene, animations, state machines), local build, preview, `--verify`, `--screenshot` work offline without an account | Runtime-sizes table lists canvas-lite 707 KB / 222 KB (column labels not confirmed; likely raw vs compressed) plus a separate WASM file | Yes, state machine number inputs | Defer. See risks below |

Rive risks (verified from Rive docs): `rive <project> --publish` (default target `local`) writes a signed `.riv` and adds a watermark unless the Workspace is on Cadet ($9 per seat per month) or higher; free plan exports "include a splash screen"; free plan allows 50 CLI publishes per month. Whether a plain local build (`rive myproject`, output `build/myproject.riv`) carries a splash was not stated in the docs I could read, and the RML state machine input syntax was not shown (docs say to use `rive schema` / `rive docs --search`). Inference: this is too much unknown for a hackathon-to-1.0 path; revisit if a visual redesign of Ayu (more complex rig, mesh deformation) is wanted.

### Recommended architecture

1. Keep `AyuAvatar` as a pure presentational component keyed by `AyuState`. Add `concerned` (brows and worry mouth, no sweat) for urgent/emergency guidance; keep `error` for failures.
2. Map voice controller states (from `AGENTS.md` section 6.2) to avatar states in one pure function, unit-testable outside React:

| Voice controller | Avatar state |
| --- | --- |
| idle, permission, review | idle |
| listening | listening |
| paused | idle (gills still) |
| processing | thinking |
| speaking | speaking |
| error | error |
| offline / app hidden long | sleeping |
| one-shot "confirmed" event | happy for about 900 ms, then back |
| urgent guidance shown | concerned |

3. Amplitude drive (Inference on design; the Web Audio API calls are standard but I did not re-verify them here):
   - Listening: create one `AudioContext` + `AnalyserNode` fed by the already-open mic `MediaStream` (do not call `getUserMedia` twice). Compute RMS from `getByteTimeDomainData`, smooth with fast attack (about 0.5) and slow release (about 0.15), write `style.setProperty("--level", v)` on the SVG root at most about 30 Hz via `requestAnimationFrame`, only while state is listening or speaking and `document.visibilityState === "visible"`. Close the context on every terminal path so it never holds the stream, consistent with the "stop all tracks" invariant.
   - Speaking: route the TTS `HTMLAudioElement` through `createMediaElementSource` into an analyser. Alternative that avoids Web Audio on iOS Safari: have the backend return a coarse RMS envelope (one value per 50 ms) alongside the audio and read it by `audio.currentTime`. eSpeak NG does not give real visemes here, so label this "amplitude-driven mouth", never "lip sync".
   - CSS: `.root[data-state="speaking"] .mouthOpen { transform: scaleY(calc(0.25 + var(--level, 0) * 0.75)); transform-box: fill-box; transform-origin: center; }` and, for listening, rotate gills by `calc(var(--level, 0) * -6deg)`.
4. Reduced motion: under `prefers-reduced-motion: reduce`, do not write `--level` at all (skip the rAF loop); show a static pose per state (mouth open at fixed 0.6 scale while speaking). The status text and `aria-live` region remain the real indicator.
5. Low-end Android: animate only `transform` and `opacity` on SVG groups, no `filter`, blur or `mix-blend-mode`; the current SVG is about 45 elements. Verify with a Chrome DevTools performance trace under 4x CPU throttle before shipping (not yet measured).

## 2. Blender automation

### Version and install

- Current (verified): Blender 5.3.1 is in the Homebrew cask; 5.3 released 2026-11-10 (non-LTS, Vulkan default on Linux and Windows); 5.2 LTS released 2026-07-14, supported until July 2028; download.blender.org serves `blender-5.2.3-macos-arm64.dmg` (346 MB).
- Recommendation: pin 5.2.3 LTS for reproducibility. Note the EEVEE engine id is `BLENDER_EEVEE` in 5.x (was `BLENDER_EEVEE_NEXT` in 4.2 to 4.5); pin the identifier to the pinned version.
- macOS without touching `/Applications` (what I did): `hdiutil attach -nobrowse -readonly -mountpoint <dir> b.dmg`, copy `Blender.app`, detach. Binary: `Blender.app/Contents/MacOS/Blender`. App size on disk 907 MB.
- Linux: official tarball from download.blender.org (I did not verify its size or checksum file presence). Not tested here.

### Verified locally (script in session scratchpad, not in repo)

Command shape: `Blender -b --factory-startup -P ayu_test.py -- EEVEE out_ 48`. Scene: 3 primitives, toon material (Diffuse, Shader to RGB, constant ColorRamp, Emission), 1280x720.

| Run | Time |
| --- | --- |
| EEVEE, 1 frame (cold shader compile) | 5.7 s render, 9.5 s wall |
| EEVEE, 48-frame turntable | 26.6 s (0.55 s/frame) |
| Cycles CPU, 32 spp, no denoise, 1 frame | 1.3 s |
| Cycles CPU, 32 spp, 48 frames | 61.7 s (1.3 s/frame) |
| GLB export of the 3-primitive scene | 152 KB (unoptimized) |

Conclusions: EEVEE works headless on macOS (Metal, no display) in 5.2.3; toon shading via Shader to RGB works (EEVEE-only node per Blender manual); `bpy.ops.export_scene.gltf` works headless. The scene is trivial, so real scenes will be slower; do not extrapolate beyond order of magnitude. Freestyle outlines did not appear in my test (console said "strokes set empty"); I did not debug it. Inference: for outlines, prefer an inverted-hull (solidify with flipped normals and backface culling) material trick or compositor edge detection, and test before committing to it.

### GitHub Actions and CPU-only Linux

- Verified runner specs (GitHub docs): `ubuntu-latest` public repo 4 vCPU / 16 GB RAM / 14 GB SSD; private repo 2 vCPU / 8 GB; `macos-latest` 3 vCPU (M1) / 7 GB. No GPU.
- EEVEE needs OpenGL or Vulkan. Blender manual (older) states minimum OpenGL 3.3. Official Blender developer statements in 2018 to 2019 threads say headless EEVEE is unsupported without a display; the workaround is Xvfb plus Mesa llvmpipe.
- One 2026-11-18 data point (PR in a third-party repo): Blender 5.2.3 LTS on a GPU-less box with Mesa software GL, 960x540 test scene: Cycles CPU 48 s (64 spp), EEVEE 99 s (peak 2.5 GB RAM), Workbench 1.1 s. EEVEE segfaulted until `libX11-xcb` and `libwayland-client` were installed. Core count not stated; single run.
- Blender 5.3 makes Vulkan the default on Linux; a GPU-less runner would rely on lavapipe. Not verified. Another project README claims Actions runners cannot run EEVEE; not a tested result.
- Recommendation: final art rendered locally. CI renders only a 320x180, Cycles CPU, 4 spp smoke frame with the pinned Blender to prove scripts still run, and checks that the committed outputs' recorded input hash matches current scripts.

### Determinism

Script-deterministic (same inputs, fixed `scene.cycles.seed`, `use_animated_seed=False`, fixed frame range, fixed camera) but not promised byte-identical across machines or Blender builds (Inference: floating point and GPU/driver differences). Record `blender --version`, script hashes and ffmpeg version in a manifest; treat the manifest, not the pixels, as the reproducibility contract.

### 2D look from Blender

Options: EEVEE toon (Shader to RGB, verified), Grease Pencil (5.0 release notes mention GP motion blur; Line Art headless behaviour not verified), Freestyle (not working in my quick test). Recommendation: do the 2D character in SVG (section 1) and use Blender only for the hero (stylized 3D Ayu "plush" in the same palette: body `#F6C9D3`, gills `#E88AA3`, ink `#172B40` from `AyuAvatar.tsx`). Re-read `DESIGN.md` sections on brand/mascot: it currently says Ayu has no human face and warns against orb/AI clichés; a heavy 3D hero should be reviewed against section 3 before building.

### Output conversion (ffmpeg 9.1, local test on 48 frames 1280x720 of a flat toon scene)

Available encoders: libvpx-vp9, libsvtav1 (4.3.0), libaom-av1, libx264, libx265, libwebp, libwebp_anim.

| Output | Size |
| --- | --- |
| PNG frame | 560 KB |
| WebM VP9 CRF 34 (48 frames) | 18 KB |
| MP4 H.264 CRF 26 | 25 KB |
| Animated WebP 640 px wide, q70 | 93 KB |
| AVIF still (libaom CRF 30) | 3.6 KB |

These are lower bounds (flat colors, static background); real scenes with gradients and grain will be 10 to 50 times larger. Budget: hero video at or under 700 KB for mobile, AVIF poster at or under 60 KB.

### GLB (optional three.js)

Export with `bpy.ops.export_scene.gltf(export_format="GLB")`; optimize with `@gltf-transform/cli` 4.5.1 (MIT) or `gltfpack` 1.3.0 (MIT, meshopt). Budget under 300 KB. Only useful if the interactive-3D hero is pursued (section 4).

## 3. Other generated assets

- Procedural SVG: agents can write and diff SVG as text; the existing `AyuAvatar` proves it. Use for spot illustrations (pills, notebook, phone), with a build step that runs `svgo`. This is the best-licensed, most reproducible route.
- Icons: lucide-react 1.84.0 already in `apps/web`; keep.
- AI raster generation (verified license facts only):
  - FLUX.1 [schnell] model card: Apache-2.0, "personal, scientific, and commercial purposes"; the card does not discuss ownership of outputs; it lists prohibited uses. Local inference on an M1 Pro is slow and heavy (not measured).
  - Stable Diffusion 3.5 Large: Stability Community License, free below USD 1M annual revenue, gated download, Acceptable Use Policy applies.
  - Google Gemini image models: Google would not give legal guidance on commercial rights in a developer forum thread and pointed to API terms; outputs carry SynthID invisible watermark and C2PA metadata even when visible watermark is disabled. Terms depend on account type.
  - Not verified: Adobe Firefly terms, Imagen terms, copyrightability of AI-only output (Inference: weakly protectable at best; check with the lead if it matters for the submission).
  - Recommendation: use only for non-brand-critical textures/backgrounds, record prompt, model, revision and license in the manifest, never depict real people or clinicians, and keep Ayu procedural.
- Indian-context illustration: `DESIGN.md` explicitly rejects mandalas, lotus, tricolour and stock-image stereotypes; identity comes from language, dates and care patterns. So illustration should be notebook, pill strip, steel tiffin, glass of water, ruled pages in Porcelain and Navy; avoid ornamental motifs.
- Fonts: Noto Sans Malayalam is SIL OFL-1.1 (verified from notofonts/malayalam repo). Devanagari is the same Noto project (Inference: also OFL-1.1; confirm in `notofonts/devanagari`). The site already depends on `@fontsource/noto-sans-malayalam` 5.3.0, `@fontsource-variable/fraunces` 5.3.0 and IBM Plex. Self-host via fontsource (no Google Fonts requests) and subset to used glyph ranges. Rendering check on 360 px width is a `DESIGN.md` requirement.

## 4. Landing page technology

### Stay in Astro (`site/`)

- Verified: `site/package.json` has astro 7.3.8, gsap 3.15.0, pagefind, Playwright, with `src/scripts/motion.ts`, `Hero.astro` (two-column headline + media slot), `scripts/capture.mjs` (screenshots) and `public/` holding only a favicon. npm latest: astro 7.4.14, gsap 3.15.1. A Next route would add JS weight and couples marketing builds to the app; the Astro site is already static.
- Inference: `site/` appears to be a GitHub Pages docs/showcase site (base path in `site.config.mjs`); confirm before putting heavy media there (Pages soft limit 1 GB site, not checked).

### Scroll-driven animation

- Verified (caniuse + MDN): CSS `animation-timeline: scroll()/view()` works in Chrome 115+, Safari 26+, Firefox 159+, about 90 percent global usage; MDN marks it Baseline 2026 newly available since October 2026.
- Pattern: `@supports (animation-timeline: scroll())` wraps scroll-linked reveals and parallax; the default (unsupported) path is the final static layout. Wrap in `prefers-reduced-motion: no-preference`.
- GSAP: verified from gsap.com/pricing and the Standard License: "100% free for all users" including previously members-only plugins (SplitText, MorphSVG); restrictions: no use inside no-code visual animation tools that compete with Webflow, no reverse engineering to build competing products; AI-generated GSAP code is explicitly allowed. Use ScrollTrigger only for things CSS cannot do (pinned sequences, frame scrubbing).

### Hero options ranked

1. Pre-rendered Blender loop (muted, `playsinline`, `preload="metadata"`, WebM VP9 plus MP4 H.264 fallback, AVIF poster as the LCP element). Predictable weight, runs on any phone.
2. Image-sequence scrubbed on canvas by scroll: striking, but 60+ AVIF/WebP frames add up (at 20 to 40 KB each, 1.2 to 2.4 MB); only on `min-width` desktops with `saveData` off.
3. three.js interactive (three 0.187.0 / r187, MIT; r3f 9.8.2; drei 10.7.9): vanilla three in an island loaded on `client:visible`, GLB under 300 KB. Real WebGPURenderer is available from `three/webgpu` but one forum report (r183) saw it 2x slower on CPU and 5 to 10x slower on first frame than WebGL on many-mesh scenes; unofficial. Skip for 1.0 unless the pre-rendered path is done and Lighthouse is green.

### Performance budget

- LCP: good at or under 2.5 s at the 75th percentile (web.dev). Budget for 4G mid-range Android: LCP at or under 2.5 s, hero poster at or under 60 KB, total transferred on first view at or under 400 KB excluding the video, video lazy-started after LCP.
- Measure with the Chrome DevTools Lighthouse and performance-trace tools; not yet measured on this site.

## 5. Reproducible asset pipeline design

### Layout

```
assets/                      # new top-level, no app code imports from it
  AGENTS.md                  # conventions, pinned versions, commands
  manifest.json              # tool versions + sha256 of inputs per output
  blender/
    common.py                # palette from tokens, camera, lights, toon material
    ayu_model.py             # procedural Ayu (primitives, curves, no external meshes)
    hero_turntable.py        # argv after "--": engine, frames, res, out
    hero_still.py
    export_glb.py
  svg/                       # source SVGs, svgo config
  encode/
    encode.sh                # ffmpeg PNG sequence -> webm, mp4, avif poster
    optimize_glb.mjs         # gltf-transform optimize
  tools/
    fetch_blender.sh         # pinned URL + checksum -> assets/.cache (gitignored)
    check_manifest.mjs       # fails if inputs hash != manifest
  out/                       # gitignored: renders, intermediate PNG
site/public/media/           # committed, small final outputs only
```

### Make targets (root `Makefile` or `assets/Makefile`)

- `make assets-tools` : run `fetch_blender.sh`, print `Blender --version`, `ffmpeg -version`, `node --version`.
- `make assets-smoke` : 320x180, Cycles CPU, 4 spp, 2 frames; used by CI.
- `make assets-render` : full EEVEE turntable and stills (local Mac), writes `assets/out/`.
- `make assets-encode` : ffmpeg to `site/public/media/`, then writes `manifest.json`.
- `make assets-check` : hash inputs, compare to manifest, check each output under its budget (fail otherwise).

Script rules: `blender -b --factory-startup` always (ignores user prefs and add-ons); seeds fixed; no network; colors read from one JSON of design tokens shared with the web app (avoid typing palettes from memory, per project rules); no absolute paths; `--python-exit-code 1` so errors fail the job (Blender CLI flag; I did not re-verify it against 5.2 docs, the manual returned HTTP 403).

### Where binaries live

- Committed to git (small, shipped): `site/public/media/*` (target total under 3 MB), SVGs.
- GitHub Release assets (verified: under 2 GiB per file, up to 1,000 assets, no total or bandwidth limit): masters (`.blend`, 4K PNG sequences, ProRes) attached to a tag like `assets-v1`; a `fetch_masters.sh` downloads by tag. No LFS: free quota is 10 GiB storage and 10 GiB bandwidth per month, data packs replaced by metered billing, and clones by teammates and CI consume bandwidth.
- Regenerate: everything else.

### CI job (GitHub Actions, public repo `ubuntu-latest`)

1. Restore cache of `assets/.cache` keyed on the pinned Blender version.
2. `make assets-tools assets-smoke assets-check`.
3. Upload smoke frame as workflow artifact (no commit).
Expect minutes, not hours; the Blender tarball download dominates (size unverified). Final art is never rendered in CI.

## Step plan an agent can execute

1. Claim an issue per `AGENTS.md` section 5 (all of this edits tracked files). Re-read `DESIGN.md` brand section for the Blender hero concept.
2. Avatar: add `concerned` state and `--level` variables to `AyuAvatar` (CSS only first); add `useAyuLevel(analyserSource, active)` hook; unit-test the controller-to-avatar mapping function; verify under reduced motion and with a 4x CPU-throttled Android profile.
3. Pin Blender 5.2.3; add `assets/tools/fetch_blender.sh`; confirm `-b --version` locally and on a throwaway Actions run to settle the EEVEE-on-runner question.
4. Write `common.py` and `ayu_model.py`; first render a still; compare to `AyuAvatar` palette; iterate until it passes a side-by-side check.
5. Add turntable render and `encode.sh`; enforce size budgets in `assets-check`.
6. Wire the hero into `site/src/components/Hero.astro` with video, poster and scroll-driven CSS; run `npm run build`, `npm test` and `npm run verify` in `site/`.
7. Run a Lighthouse / performance trace on mobile emulation; record results in `docs/validation.md` (not invented numbers).
8. Add `assets/AGENTS.md`, update `docs/decisions.md` (ADR: keep SVG/CSS Ayu, no Lottie/Rive), open PR.

## Risks and unknowns

- EEVEE on a GPU-less Linux runner is unverified; one third-party measurement only. Test early.
- My local Blender test used a trivial scene; real timing and size numbers will differ materially.
- Freestyle outline did not render in my quick test; line-art strategy is open.
- Rive: local-build watermark and signing behavior, RML state machine syntax and runtime size columns unverified. Rive CLI and RML are recent; docs may change.
- Blender CLI manual and release-note pages returned HTTP 403; CLI flag names (`--python-exit-code`, `--gpu-backend`) are from memory, confirm with `Blender --help`.
- AI-image output licensing and copyrightability not settled; Adobe Firefly and Imagen terms not checked.
- `DESIGN.md` discourages mascots and decorative illustration as identity; a heavy 3D Ayu hero may conflict and needs the lead's approval.
- Devanagari font license assumed OFL by family; not directly fetched.
- Cross-platform byte-identical renders are not achievable; reproducibility is at the script and manifest level.
- three.js r187 date inferred as 2026-10-30 (page omitted the year).

## Sources (accessed 2026-12-10)

- Repo files read: `apps/web/components/ayu/AyuAvatar.tsx`, `AyuAvatar.module.css`, `site/package.json`, `site/src/components/Hero.astro`, `DESIGN.md`, `AGENTS.md`.
- https://www.blender.org/download/ (via web search: 5.1.2 listed 2026-05-19) and https://download.blender.org/release/ (Blender5.0 to 5.3 dirs; 5.2.3 macOS arm64 dmg 346 MB, HEAD request)
- Local Blender 5.2.3 LTS run output (build 2026-10-22): headless EEVEE, Cycles, GLB export timings above.
- https://phoronix.com/news/Blender-5.3-Released and https://www.gamingonlinux.com/2026/11/the-incredible-open-source-3d-creation-suite-blender-5-3-is-out-with-vulkan-by-default/ : 5.3 release 2026-11-10, Vulkan default (via search summary).
- https://www.blender.org/releases/5-2/ (via search summary): 5.2 LTS 2026-07-14, supported until July 2028.
- https://github.com/jonhill90/central-hub/pull/504 : Blender 5.2.3 llvmpipe EEVEE 99 s vs Cycles 48 s at 960x540, missing libs.
- https://projects.blender.org/blender/blender/issues/54638 and https://devtalk.blender.org/t/blender-2-8-unable-to-open-a-display-by-the-rendering-on-the-background-eevee/1436 : older statements on headless EEVEE (via search summary).
- https://docs.github.com/en/actions/reference/runners/github-hosted-runners : runner specs.
- https://docs.github.com/en/billing/concepts/product-billing/git-lfs : LFS 10 GiB storage and bandwidth free; https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases : release asset limits; https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage : per-file LFS limits.
- https://rive.app/agents , https://rive.app/docs/cli/overview , https://rive.app/docs/cli/getting-started.md , https://rive.app/docs/cli/reference/commands.md , https://rive.app/docs/runtimes/advanced-topic/rml.md , https://rive.app/pricing , https://github.com/rive-app/rive-runtime (MIT), https://rive.app/docs/runtimes/runtime-sizes.md (via search summary: canvas-lite 707KB/222KB).
- https://github.com/LottieFiles/dotlottie-web (MIT, state machines, theming); unpkg README 0.81.0 (WASM about 500 KB compressed, via search summary); https://lottiefiles.github.io/lottie-docs/ ; https://pypi.org/pypi/lottie/json (0.7.2, AGPLv3+, 2025-05-01).
- https://motion.dev/docs/react-reduce-bundle-size (via search summary; LazyMotion about 5 KB, full about 43 KB); https://www.pkgpulse.com/guides/framer-motion-vs-motion-one-vs-autoanimate-2026 (animate() 3.8 kB, third-party).
- npm registry via `npm view` (2026-12-10): three 0.187.0, @react-three/fiber 9.8.2, @react-three/drei 10.7.9, motion 15.0.2, lottie-web 5.13.0, @lottiefiles/dotlottie-web 0.83.2, @rive-app/canvas-lite 2.58.0, gsap 3.15.1, astro 7.4.14, @gltf-transform/cli 4.5.1, gltfpack 1.3.0.
- https://gsap.com/pricing/ and https://gsap.com/standard-license : GSAP free, plugins included, restrictions.
- https://caniuse.com/mdn-css_properties_animation-timeline_scroll and https://developer.mozilla.org/en-US/docs/Web/CSS/animation-timeline : scroll-driven animation support and Baseline 2026.
- https://github.com/mrdoob/three.js/releases : r187 latest; https://threejs.org/manual/en/webgpurenderer (via search) and discourse thread on WebGPURenderer performance (unofficial).
- https://web.dev/articles/lcp : LCP thresholds.
- https://huggingface.co/black-forest-labs/FLUX.1-schnell : Apache-2.0; https://huggingface.co/stabilityai/stable-diffusion-3.5-large : Stability Community License; https://discuss.ai.google.dev/t/commercial-use-of-existing-nano-banana-pro-images-generated-in-google-ai-studio-during-google-ai-pro-promotion/188263 : Google terms ambiguity.
- https://github.com/notofonts/malayalam : OFL-1.1.
