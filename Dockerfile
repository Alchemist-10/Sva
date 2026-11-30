# Single-container image for a Hugging Face Docker Space (see docs/deploy-hf.md).
# Compose still uses backend/Dockerfile and apps/web/Dockerfile.
# Next.js serves :7860 and already proxies /api/* to the API on 127.0.0.1:8000, so no reverse proxy.
FROM node:22.20.0-bookworm-slim AS web
WORKDIR /src/apps/web
COPY contracts/ts /src/contracts/ts
COPY apps/web/package.json apps/web/package-lock.json apps/web/.npmrc ./
RUN npm ci --no-audit --no-fund
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/web ./
RUN npm run build

FROM python:3.12.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends espeak-ng=1.51+dfsg-10+deb12u2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src/backend
COPY contracts/python /src/contracts/python
COPY backend/requirements.txt ./requirements.txt
RUN pip install -r requirements.txt

RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download("Systran/faster-whisper-base", revision="ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66", local_dir="/models/whisper-base", allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"])' \
    && echo 'd01c3014881c9c6f3133c182f3d2887eb6ca1c789a7538c5c007196857a0a6a9  /models/whisper-base/model.bin' | sha256sum -c - \
    && rm -rf /models/whisper-base/.cache
COPY backend/app ./app

COPY --from=web /usr/local/bin/node /usr/local/bin/node
COPY --from=web /src/apps/web/.next/standalone /app/web
COPY --from=web /src/apps/web/.next/static /app/web/.next/static
COPY --from=web /src/apps/web/public /app/web/public
COPY scripts/start-space.sh /app/start-space.sh

ENV HF_HUB_OFFLINE=1 ORT_DISABLE_TELEMETRY=1 \
    STT_PROVIDER=local TTS_PROVIDER=local EXTRACTION_PROVIDER=rules \
    WHISPER_MODEL_DIR=/models/whisper-base ALLOW_EXTERNAL_PROVIDERS=false \
    NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=7860 \
    API_INTERNAL_URL=http://127.0.0.1:8000

# Spaces run the container as uid 1000.
RUN useradd --uid 1000 --no-create-home sva
USER sva

EXPOSE 7860
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:7860/api/livez', timeout=3)"
CMD ["bash", "/app/start-space.sh"]
