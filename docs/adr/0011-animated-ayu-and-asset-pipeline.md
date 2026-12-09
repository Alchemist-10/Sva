---
status: accepted
date: 2026-12-10
---

# Ayu animates in SVG and CSS; landing assets come from a scripted Blender and ffmpeg pipeline

In the app, Ayu stays the hand-authored SVG axolotl (`apps/web/components/ayu/AyuAvatar.tsx`) animated with CSS. A `--level` custom property, fed by an `AnalyserNode` on the mic (listening) and on TTS playback (speaking), drives the mouth and gills; a calm `concerned` state is added for urgent flows. No runtime dependency, reduced-motion handled with static poses. The lead's 2026-12-10 request for an animated 2D Ayu overrides the DESIGN.md ban on animated assistant avatars for Ayu only; Ayu's motion mirrors real app states and never decorates.

The landing site stays in Astro (`site/`). Its heavy assets come from `assets/pipeline/`: Blender 5.2 LTS run headless (`blender -b -P scene.py`) builds a stylized Ayu scene procedurally and renders image sequences with EEVEE on the lead's Mac (Cycles CPU as fallback), ffmpeg encodes WebM/AVIF, and icons and manifest images are generated from the SVG master. Final small outputs are committed; large masters go to GitHub Release assets. CI runs a smoke render and a manifest-hash check, not the full render. GSAP (free under its standard licence) and CSS scroll-driven animations power the landing motion; no three.js in 1.0. Source: `docs/research/visual-assets-pipeline.md`.

## Considered options

- **Lottie / dotLottie**: about 500 KB WASM player, and hand-writing Lottie JSON is error-prone for agents. Rejected.
- **Rive**: best state machines, but files need the Rive editor or a new CLI whose licence terms for local builds were not verifiable. Deferred.
- **three.js 3D Ayu in the app**: heavy on low-end phones. Deferred beyond 1.0.
- **Generative image models for characters**: output licensing unsettled; allowed only for background textures with recorded provenance.
