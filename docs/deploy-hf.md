# Public demo on a Hugging Face Space

Optional public demo, synthetic data only. The judge path stays `docker compose up --build`.

## What runs

Root `Dockerfile` builds one image: Next.js on port 7860 (the Space port) and the FastAPI API on `127.0.0.1:8000` inside the container, started by `scripts/start-space.sh`. Next already proxies `/api/*` to the API, so there is no reverse proxy. The pinned Whisper base model is downloaded and checksummed at image build time; eSpeak NG comes from Debian. The container runs as uid 1000, no keys, no external providers.

## One-time setup (lead, manual)

1. Create a Space at <https://huggingface.co/new-space>: SDK **Docker**, template **Blank**, hardware **CPU basic (free)**, visibility **Public**. Note its id, e.g. `your-user/sva`.
2. Create a token at <https://huggingface.co/settings/tokens>: fine-grained, **write** access to that one Space only.
3. In GitHub, `Settings > Secrets and variables > Actions`:
   - Secret `HF_TOKEN` = the token.
   - Variable `HF_SPACE` = the Space id (`your-user/sva`).
4. Run the `deploy-hf` workflow once (`Actions > deploy-hf > Run workflow`), or push to `main`. Watch the Space build log; first build takes several minutes.
5. Open `https://<user>-<space>.hf.space` directly (not the huggingface.co page, whose iframe may block the microphone).

## Workflows

- `.github/workflows/deploy-hf.yml`: on push to `main`, uploads the repo (minus `.github/`) to the Space with a generated Space card `README.md` (`sdk: docker`, `app_port: 7860`). Files removed from the repo are removed from the Space.
- `.github/workflows/keepalive-hf.yml`: every 6 h, requests `/api/livez`. Free Spaces sleep after 48 h without visits.

Both skip silently while `HF_SPACE` is unset. The keepalive host is derived from `HF_SPACE` (lowercase, `/ _ .` to `-`); check it matches the Space URL.

## Local check

```sh
docker build -t sva-space .
docker run --rm -p 127.0.0.1:7860:7860 sva-space
curl -s http://127.0.0.1:7860/api/livez    # {"alive":true}
curl -s http://127.0.0.1:7860/api/health   # stt/tts "ready"; 503 while rules extraction is unavailable
```

## Limits

- Free CPU basic: 2 vCPU, 16 GB RAM, no GPU. One transcription and one synthesis at a time; others get `BUSY`.
- Audio is processed on the Hugging Face host, not on the phone. The demo is public: synthetic data only, never real patient audio.
- Container disk is ephemeral; nothing server-side persists. Care data stays in each browser's IndexedDB.
- GitHub scheduled runs can be delayed and stop after 60 days of repo inactivity. Hugging Face may still restart or pause a Space; it is not an uptime guarantee.
- Delete the Space and the token after the event.
