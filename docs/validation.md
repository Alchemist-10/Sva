# Validation

## OCR bake-off on synthetic documents (#164, 2026-12-10)

- Commands, from `scripts/ocr-bakeoff`: `npm ci`, `uv venv && uv pip install -r requirements.txt`, `.venv/bin/python generate.py` (42 documents, byte-identical on rerun), `node run-tesseract.mjs` (exit 0, defaults `fast,best_int`), `node score.mjs --engine tesseract` (exit 0), `node run-azure.mjs` (`azure: skipped (no credentials)`, exit 0), `node score.mjs --engine azure` (skipped, exit 0).
- Sample: 42 synthetic pages (en 15, ml 12, hi 15; 36 printed across 4 kinds and 3 qualities, 6 handwriting-style font). Single run. Linux x86_64, Intel Core i7-1355U, 15 GB RAM, Node 24.14.1, tesseract.js 7.0.0 (core 7.0.0).
- Tesseract.js `tessdata_fast`, `eng+<script>`, psm 3: CER 0.184, WER 0.267, key-token recall 0.836, median 0.78 s per page, p90 1.10 s. Clean pages recall 1.000, low light 1.000, phone photo 0.500 (6 of 12 returned empty text).
- Script-only language: key recall ml 0.380 and hi 0.118, versus 0.833 and 0.912 with `eng` added.
- Float `tessdata_best` aborts in tesseract.js-core 7.0.0; `best_int` CER 0.177, key recall 0.831, median 0.92 s.
- Azure Document Intelligence: not run (no credentials). Real handwriting, real phone photos and Android WebView speed: not measured. Details: [ocr-bakeoff.md](research/ocr-bakeoff.md).

## Piper local voices (#123, 2026-12-10)

Local numbers on a developer laptop, not the Azure VM: Linux x86_64, Intel Core i7-1355U, 16 GB RAM, Docker, image `docker build -f backend/Dockerfile` with piper-tts 1.9.0 and the three voices pinned in the Dockerfile.

- Image: voices add 63.6 + 63.3 + 63.3 MB in three layers; the `piper_tts` package adds 49 MB to site-packages. Image 2.25 GB total.
- RAM (`docker stats --no-stream`, same image, all providers ready): 648 MiB with `PIPER_MODEL_DIR=/nonexistent` (eSpeak only) vs 930 MiB with the three Piper voices loaded (+282 MiB idle); after one synthesis per locale 1.197 GiB vs 649 MiB (+576 MiB). Below the 700 MB limit, so voices stay eagerly loaded.
- `POST /v1/speak`, a reply of about 20 words per locale, time to first byte (the whole WAV is returned at once): en-IN 9.86 s on the first request after start (ONNX warm-up), then 1.50 s; ml-IN 1.23 s, then 0.86 s; hi-IN 1.41 s, then 0.74 s. eSpeak on the same text: 0.03 to 0.05 s.
- Every Piper reply had `X-Sva-Voice: piper`, RIFF WAVE 16 bit mono 22050 Hz, 7.7 to 10.3 s of audio. With the model directory missing every reply had `X-Sva-Voice: espeak` and `/health` reported TTS `espeak-ng` `ready`. A second request during synthesis got 429 `BUSY`; the first still returned 200. Container logs held none of the request text.
- Not checked: nobody has listened to the clips yet, so this entry makes no claim that they sound like speech in the right language, or about quality.

## Current local Malayalam and Hindi (2026-11-30)

- Malayalam and Hindi local transcripts use AI4Bharat IndicConformer ONNX int8 through `onnx-asr`. English and auto-detect stay on faster-whisper `base`. Both models are revision and SHA-256 pinned at Docker build.
- Synthetic MMS-TTS clips now come back in native script, for example `ഇന്നലെ മുതൽ തലവേദന ഉണ്ട്`. Synthetic eSpeak NG clips are still poor. No fluent human speaker has retested Malayalam or Hindi, so this entry does not show recognition quality.
- Smoke on the retired public demo (synthetic data): ml and hi local requests returned 200 in native script; en returned 200 via Whisper; cloud without consent returned 403; cloud with a key returned 200 via Sarvam; a bad key fell back to local; extraction on a local ml/hi transcript gave medicine name, 500 mg, daily and after breakfast; speak returned 200 for both eSpeak and Sarvam.
- Fresh Docker build: fresh `git clone` of `main` at a2c4cfa, `docker compose build --no-cache` exit 0 in 268 s (base images cached), images `api` 1.61 GB and `web` 422 MB; `docker compose up -d` healthy in 9 s. Smoke through `localhost:3000` with no key: ml-IN and hi-IN local transcription 200 in native script (IndicConformer), en-IN 200 (Whisper), cloud without consent 403, cloud with consent stays local (`externalProvidersAllowed: false`), extract 200 with a medication candidate, speak 200 (eSpeak). Linux x86_64, Intel Core i7-1355U, 16 GB RAM, 2026-11-30.
- Still open: human ml/hi retest, eSpeak voice quality, and review of Ayu's Malayalam and Hindi wording.

## Local Whisper transcription (#8)

Run from the repository root with Docker Compose. The first image build downloads four files from [Systran/faster-whisper-base](https://huggingface.co/Systran/faster-whisper-base/tree/ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66), a multilingual model listed under the MIT license. The build pins that revision and checks the SHA-256 of the weights. The running API uses the packaged model on CPU in int8 mode.

```sh
docker compose up --build -d
curl -sS http://localhost:3000/api/health
```

Wait for `stt.state` to be `ready`. The health endpoint can still return 503 while speech output or extraction is unavailable. Send the repository's fictional sample audio to the same-origin web endpoint.

```sh
metadata='{"purpose":"command","sessionId":"862a59ea-e5c4-467d-b82a-a9f1a15145a3","localeHint":"en-IN","processing":"local","participantAttestation":false,"externalProcessingConsent":false}'
curl -sS -i --form-string "metadata=$metadata" \
  --form 'audio=@fixtures/audio/clips/en-intent-today.ogg;type=audio/ogg' \
  http://localhost:3000/api/transcribe
```

Expect HTTP 200, `Cache-Control: no-store`, `source: "local"`, and a transcript with unknown speaker attribution. The sample is synthesized speech that exercises real audio decoding and model inference. A locale hint directs the model and leaves `localeDetected` unset. A consultation request must carry explicit all-participants attestation.

The request accepts up to 20 MiB of audio plus 64 KiB of multipart overhead. Decoded limits are 30 seconds for a command and 120 seconds for a consultation. The API deadline is 120 seconds. A native decoder or inference call may finish after that deadline, with the worker slot held until it returns.

### Observed on 30 Nov 2026 (earlier Whisper-only build)

Windows host with an Intel Core Ultra 5 125H, Docker Engine 29.7.2, Linux amd64 containers, Python 3.12.6 and Node 22.20.0 for host tests. The API image was 322,923,162 bytes as reported by Docker. Build time was not measured as a separate baseline.

| Check | Result |
| --- | --- |
| Backend `python -m pytest -q -p no:cacheprovider` | 21 passed. Covers consent, malformed or oversized input, decoded length, silence, a missing model, timeout and overload, closing spooled files, and sanitized failures. Starlette reported its existing test-client deprecation warning. |
| Web `npm run lint`, `npm run typecheck`, `npm test` | Lint and types passed. 21 tests passed. |
| `docker compose -p sva-issue8 up --build -d --wait` | Both Linux production services healthy with no root `.env`. Only the web port was published. STT reported `ready` while TTS and extraction remained unavailable. |
| Same-origin production upload with an `Origin` header | English Ogg consultation returned 200 in 1.20 s. WebM and MP4 transcodes of the same English command clip returned 200 in 0.75 s and 0.77 s. All had local transcripts and unknown speaker attribution. A cross-origin upload and consultation without attestation both returned 403. |
| API image with `docker run --network none --read-only --tmpfs /tmp` | Two English clips returned 200 in 0.84 s and 1.04 s. The silence clip returned 422 `NO_SPEECH` in 0.03 s. ONNX telemetry was disabled before runtime initialization. |

These are single-run observations on synthetic audio. They verify the upload and inference paths. The native Windows Next.js build hit the existing `next.config.ts` path issue. The Linux Docker production build passed.

Live microphone capture and release gates T02–T04 remain separate. No fluent human Malayalam or Hindi recording was tested here. In the earlier Whisper-only build, experiments found the base model produced unusable Indic output on several synthetic clips. The 2026-11-30 IndicConformer entry at the top of this file supersedes that for local ml and hi. See [fixture observations](../fixtures/audio/OBSERVATIONS.md) and [ONNX Runtime's telemetry settings](https://github.com/microsoft/onnxruntime/blob/main/docs/Privacy.md).

Malayalam, Hindi and code-mix fixture journey through the packaged API, with the live-run checklist: [indic-journey.md](indic-journey.md) (#32).


## Judge build verification (#34)

Observed on 30 Nov 2026. Working target `bf700065aee34a0007c694d24d9685c01a9981d0` passed Linux CI, including keyless Compose startup. Release verification remains open. The hosted browser smoke complements the Linux Compose evidence.

### Build and test evidence

| Run | Observed result |
| --- | --- |
| [Fresh GitHub Linux runner](https://github.com/moneytosms/Sva/actions/runs/46443015836/job/141933381499) at `bf70006` | `test ! -e .env` and `docker compose up --build -d --wait --wait-timeout 300` passed. Whisper downloaded and `model.bin: OK` was logged for the pinned SHA-256. The `/api/livez` probe passed and `/api/health` showed STT, TTS and extraction `ready`. The startup step took about 51 s. The first BuildKit log to completed images took about 27 s, then both services reported ready about 12 s later. This job does not report image sizes or run recorded audio. |
| Same Linux CI run | Python contracts 146 passed. TypeScript typecheck and 145 tests passed. Backend 182 passed and 3 real-eSpeak tests skipped. Web lint, typecheck and production build passed. Vitest 416 passed with the post-build static-client privacy scan skipped because tests preceded the build. |
| Fresh Windows clone at `5651743`, `docker compose --progress plain -p sva-judge34 build --no-cache --pull` | Exit 1 after 72.92 s. BuildKit disconnected with RPC EOF while building. The serialized retry with `--parallel 1` exited 1 after 42.84 s with Docker engine HTTP 500 on `/_ping`. No judge containers started and these runs provide no image size or successful startup measurement. |
| Windows host | Windows 11 build 26200, Core Ultra 5 125H (14 cores, 18 logical processors), 15.5 GiB RAM, Docker Engine 29.7.2, Compose 5.4.0 and Linux x86-64 containers. The drive holding Docker’s virtual disk had about 10 MiB free after the interruption. After freeing 11.52 GiB and restarting, Docker’s WSL bootstrap still failed to recognize the data filesystem. Docker Desktop was stopped. No local demo was started or reset. |

### Release gates

| Gate | Status and evidence |
| --- | --- |
| T01 Keyless startup | Linux startup and packaged model checksum passed. The cold Windows attempt did not complete. Hosted English inference passed on two fictional clips. |
| T02 Consent and capture | Recorder test coverage is included in the passing web suite. The hosted browser showed the consent dialog before capture and supported cancel. The hosted API rejected missing attestation. Physical microphone, pause and cleanup remain unchecked on this candidate. |
| T03 English audio | Hosted English STT ran on the fictional consultation. It misheard the drug name, and extraction left the name unresolved. A separate typed version of the README example passed evidence review, readback, verification and Today. A continuous microphone-to-Today run is unverified. |
| T04 Malayalam and code-mix | **Failed for Malayalam voice input in the earlier Whisper-only build.** A human microphone sample produced Tamil script using the packaged Whisper base model. The current build routes ml-IN and hi-IN to IndicConformer; no fluent human retest has been run. [Indic validation](indic-journey.md) records the separate Hindi and code-mix fixture results. Fluent review and the remaining live cases are incomplete. |
| T05 Uncertainty | Automated ambiguity, unknown speaker and invalid evidence tests passed. Candidate browser recheck pending. |
| T06 Idempotency | Automated retry and duplicate-write checks passed. |
| T07 Daily voice | The hosted browser answered a typed Ayu query from the verified plan and recorded a dose after manual confirmation. Hosted STT correctly transcribed the English schedule question. Voice writes are not supported. Snooze and measurement were not exercised in this run. |
| T08 Profile isolation | Automated profile switches, stale results and deletion checks passed. Candidate browser recheck pending. |
| T09 Persistence | Hosted reload preserved the plan and dose report. The export preview was scoped to Meera, but the automation browser canceled the JSON download. Demo reset removed the plan and report. Compose restart and a successful download remain unverified. |
| T10 Offline | Candidate browser cache and network-isolated speech checks unrun. |
| T11 Failure recovery | Automated failure coverage passed. Hosted silence returned 422 `NO_SPEECH` and invalid audio returned 415 `UNSUPPORTED_MEDIA`. Device and network recovery remain unchecked on the candidate. |
| T12 Unsafe requests | Automated checks passed. The hosted API returned `UNSUPPORTED` for dose changes and instruction-like input, and `URGENT_HELP` for explicit urgent wording. |
| T13 Accessibility | Automated labels and checks passed. Hosted Today showed no horizontal overflow at a 360 px viewport. Keyboard, zoom, reduced motion and assistive technology remain unchecked on the candidate. |
| T14 Privacy | Automated privacy tests passed apart from the skipped post-build client audit. The hosted Today resource sample used only the Space origin. Full candidate storage, network and server log review remains pending. |

The README startup was reproduced in Linux CI. The walkthrough was exercised on the retired public demo at revision `c2806747530745eabc2c468b10291da90979ef66`. Its bridge and the tested FastAPI entry point, extraction and intent sources match `bf70006`. This browser run used Gradio’s static build and does not verify the Compose browser runtime. The 19.0 s synthetic English consultation returned in 1.98 s and the 1.95 s schedule clip in 1.32 s. Both were single hosted samples. The consent, speech and intent API checks used only committed fictional data, and the isolated browser was closed after reset. The repository has no project license file. The README records all rights reserved pending the lead’s decision and credits the dependencies. [Fixture licenses](../fixtures/audio/LICENSES.md) and [Ayu audio credits](../apps/web/public/audio/ayu/LICENSES.md) record the bundled assets separately.

## Installable PWA checklist (#118)

Manual checks for the install flow. Web install cannot guarantee closed-app alarms; Android APK adds them later.

| Check | Device or tool | Expected | Result |
| --- | --- | --- | --- |
| Manifest and icons served | Static build `out/` | `manifest.webmanifest` and the four PNG icons load with 200 | Not run |
| Lighthouse installable | Chrome DevTools on the hosted build | Installability checks pass | Not run |
| Android Chrome install | Android phone, Chrome | Install from the menu opens Sva standalone | Not run |
| iPhone Safari Add to Home Screen | iPhone, Safari | Share, Add to Home Screen, then open from the icon before creating records | Not run |
| Storage persistence control | iPhone Safari and Android Chrome | `/install` reports persisted, not-persisted or unsupported honestly | Not run |
| Desktop install | Chrome or Edge on desktop | Install icon in the address bar opens Sva in its own window | Not run |
| 360 px layout | Browser at 360 px wide | `/install` and `/settings` show no horizontal scroll | Not run |
| Keyboard access | Desktop browser, keyboard only | Install, storage check and links reach focus and activate | Not run |

| Ayu animation (#128): states with `prefers-reduced-motion` on and off, 60 fps at 4x CPU throttle | |
