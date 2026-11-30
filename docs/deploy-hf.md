# Public demo on a Hugging Face Space

Optional public demo, synthetic data only. The judge path stays `docker compose up --build`.

Live: <https://moneytosms-sva.hf.space> (Space `moneytosms/sva`).

## Why Gradio and not Docker

Free Hugging Face accounts cannot create Docker or Gradio `cpu-basic` Spaces (`402 Payment Required`, PRO only). They can host up to two Gradio Spaces on ZeroGPU. So the Space uses the Gradio SDK on `zero-a10g`, but never requests the GPU: speech runs on the Space CPU, exactly as in Compose.

## What runs

`scripts/build-hf-space.sh <out>` assembles the Space folder:

- `web/`: static export of `apps/web` (`output: "export"`, built from a copy without the `/api` route handlers and tests).
- `app.py` (from `space/app.py`): a `gr.Server` that serves `web/` at `/` and the unchanged FastAPI backend (`backend/app`) at `/api/livez|health|capabilities|speak|transcribe`, the same paths the Next.js proxy exposes. It downloads the pinned Whisper base and both pinned IndicConformer models (ml, hi) at startup and checks their sha256. One unused `@spaces.GPU` function exists only because ZeroGPU will not boot without one.
- `requirements.txt` from `backend/requirements.txt`, minus the packages the Space preinstalls (gradio, spaces, huggingface_hub) and pydantic (`gradio[mcp]` caps it at 2.12.5; backend and contract tests pass on it).
- `packages.txt`: `espeak-ng`.
- `README.md`: Space card (`sdk: gradio`, `sdk_version: 6.32.0`, Python 3.12).

The Space needs the variable `GRADIO_SSR_MODE=false`, or Gradio serves its own page at `/`.

## Deploy by hand

```sh
hf auth login
hf repos create <user>/sva --type space --space-sdk gradio --flavor zero-a10g --public   # once
hf spaces variables add <user>/sva -e GRADIO_SSR_MODE=false                              # once
bash scripts/build-hf-space.sh ~/.cache/sva-hf-space
hf upload <user>/sva ~/.cache/sva-hf-space . --repo-type space --exclude "models/*" --delete "*"
hf spaces wait <user>/sva --timeout 20m
```

## Deploy from GitHub

- `.github/workflows/deploy-hf.yml`: on push to `main`, builds the folder and uploads it. Needs secret `HF_TOKEN` (fine-grained, write access to the Space only) and variable `HF_SPACE` (`moneytosms/sva`). Skips while `HF_SPACE` is unset.
- `.github/workflows/keepalive-hf.yml`: every 6 h, requests `/api/livez`. Free Spaces sleep after 48 h without visits. The host is derived from `HF_SPACE` (lowercase, `/ _ .` to `-`).

## Limits

- Audio is processed on the Hugging Face host, not on the phone. The demo is public: synthetic data only, never real patient audio.
- One transcription and one synthesis at a time; others get `BUSY`. CPU only.
- `/api/health` returns 503 while rules extraction is unavailable, same as Compose.
- Care data stays in each browser's IndexedDB; nothing persists on the Space.
- The next.config security headers do not apply to a static export; `app.py` sets `nosniff` and `no-referrer`. `Permissions-Policy` is not set, so the microphone also works inside the huggingface.co iframe.
- GitHub scheduled runs can be delayed. Hugging Face may still restart or pause a Space; this is not an uptime guarantee.
- Delete the Space and token after the event.

## Opt-in cloud speech (Sarvam)

Off by default. External providers are allowed on the Space, but no key is required:

- Server key (optional): add `SARVAM_API_KEY` as a Space secret (Settings, Variables and secrets). The Space never ships a key.
- Own key: users can paste their own Sarvam key in Settings. It is sent per request in the `X-Sarvam-Key` header, kept in browser memory only, and never logged or echoed. It replaces the server key when present.

Audio leaves the Space for Sarvam only when the user turns on the separate external-processing toggle for that recording, and a key (own or server) is available. Otherwise speech stays on the Space CPU (Whisper). Model: `saaras:v4`, mode `transcribe`. Clips are sent in 29 s chunks.

If Sarvam returns 401, 402 (no credits), 403 or 429, or is unreachable, the request falls back to local Whisper and the response reports `source: "local"`. Timeouts are not retried locally.

Sarvam voice (`/v1/speak`) runs only when the request carries `X-Sva-External-Consent: true` and a key. Successful Sarvam audio is marked `X-Sva-Voice: sarvam`; any Sarvam failure falls back to eSpeak, marked `X-Sva-Voice: espeak`. Model `bulbul:v4-flash`, WAV, 15 s timeout, 5 MB cap.
