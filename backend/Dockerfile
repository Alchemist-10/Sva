# Build context: repository root (needs contracts/python).
FROM python:3.12.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /src/backend

RUN apt-get update \
    && apt-get install -y --no-install-recommends espeak-ng=1.51+dfsg-10+deb12u2 \
    && rm -rf /var/lib/apt/lists/*

COPY contracts/python /src/contracts/python
COPY backend/requirements.txt ./requirements.txt
RUN pip install -r requirements.txt

RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download("Systran/faster-whisper-base", revision="ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66", local_dir="/models/whisper-base", allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"])' \
    && echo 'd01c3014881c9c6f3133c182f3d2887eb6ca1c789a7538c5c007196857a0a6a9  /models/whisper-base/model.bin' | sha256sum -c - \
    && rm -rf /models/whisper-base/.cache
ENV HF_HUB_OFFLINE=1 ORT_DISABLE_TELEMETRY=1

COPY backend/app ./app

RUN useradd --system --uid 10001 --no-create-home sva
USER sva

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
