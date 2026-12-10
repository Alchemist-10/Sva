# Build context: repository root (needs contracts/python).
FROM python:3.12.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /src/backend

RUN apt-get update \
    && apt-get install -y --no-install-recommends espeak-ng=1.51+dfsg-10+deb12u2 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:0.13.13 /uv /usr/local/bin/uv
COPY contracts/python /src/contracts/python
COPY backend/requirements.txt ./requirements.txt
RUN uv pip install --system --no-cache -r requirements.txt

RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download("Systran/faster-whisper-base", revision="ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66", local_dir="/models/whisper-base", allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"])' \
    && echo 'd01c3014881c9c6f3133c182f3d2887eb6ca1c789a7538c5c007196857a0a6a9  /models/whisper-base/model.bin' | sha256sum -c - \
    && rm -rf /models/whisper-base/.cache
RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download("OpenVoiceOS/ai4bharat-indicconformer-ml-onnx", revision="e3c79c0a33835432119fd27bf7d53a40138a6401", local_dir="/models/indicconformer-ml", allow_patterns=["config.json", "model.int8.onnx", "vocab.txt"])' \
    && echo 'e1d1bfd48ecc92d3731b40f14e4ed68741b7365d42835ae0fab87ea2fdb9a415  /models/indicconformer-ml/model.int8.onnx' | sha256sum -c - \
    && rm -rf /models/indicconformer-ml/.cache
RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download("OpenVoiceOS/ai4bharat-indicconformer-hi-onnx", revision="8960b8611af5b8c375d442d52907360176410c8b", local_dir="/models/indicconformer-hi", allow_patterns=["config.json", "model.int8.onnx", "vocab.txt"])' \
    && echo 'c2044177b6d44494fe40be755466845a4c7bd1b5a5d1f6a15b33b2b4ba6011cd  /models/indicconformer-hi/model.int8.onnx' | sha256sum -c - \
    && rm -rf /models/indicconformer-hi/.cache
RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download("intfloat/multilingual-e5-small", revision="614241f622f53c4eeff9890bdc4f31cfecc418b3", local_dir="/models/visit-answers", allow_patterns=["tokenizer.json", "onnx/model_qint8_avx512_vnni.onnx"])' \
    && echo 'dd476dd0c2514e9b9be83aeb3853fac0763e0bdf4a71645407587d77c48a2d88  /models/visit-answers/onnx/model_qint8_avx512_vnni.onnx' | sha256sum -c - \
    && echo '0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39  /models/visit-answers/tokenizer.json' | sha256sum -c - \
    && rm -rf /models/visit-answers/.cache
# Piper voices (licences in docs/voice-licences.md), flattened to /models/piper/<voice>.onnx[.json].
RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download("rhasspy/piper-voices", revision="3aa81dc90fa03bbac332095ba85e1f705d495d13", local_dir="/tmp/piper", allow_patterns=["en/en_GB/alba/medium/en_GB-alba-medium.onnx", "en/en_GB/alba/medium/en_GB-alba-medium.onnx.json"])' \
    && mkdir -p /models/piper && mv /tmp/piper/en/en_GB/alba/medium/en_GB-alba-medium.onnx /tmp/piper/en/en_GB/alba/medium/en_GB-alba-medium.onnx.json /models/piper/ \
    && echo '1f9da809b6da1ef4190bb5dd6cce4f4af803274539e9cf9e0693085150bac3d7  /models/piper/en_GB-alba-medium.onnx' | sha256sum -c - \
    && echo 'ed4b1f015a8aae5eb26d4bdeed7b712c660f5698a0dd954aa6df9c8be60b900b  /models/piper/en_GB-alba-medium.onnx.json' | sha256sum -c - \
    && rm -rf /tmp/piper
RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download("rhasspy/piper-voices", revision="3aa81dc90fa03bbac332095ba85e1f705d495d13", local_dir="/tmp/piper", allow_patterns=["ml/ml_IN/meera/medium/ml_IN-meera-medium.onnx", "ml/ml_IN/meera/medium/ml_IN-meera-medium.onnx.json"])' \
    && mkdir -p /models/piper && mv /tmp/piper/ml/ml_IN/meera/medium/ml_IN-meera-medium.onnx /tmp/piper/ml/ml_IN/meera/medium/ml_IN-meera-medium.onnx.json /models/piper/ \
    && echo '2e2687c43d0259d6586787c60707de4fd2e4bacb0006c6e1cc0eca35b69a7e9f  /models/piper/ml_IN-meera-medium.onnx' | sha256sum -c - \
    && echo '8afdf194bf8867fe0e83801663611df083404abfbbc0fceffce2b6abb305603d  /models/piper/ml_IN-meera-medium.onnx.json' | sha256sum -c - \
    && rm -rf /tmp/piper
RUN python -c 'from huggingface_hub import snapshot_download; snapshot_download("rhasspy/piper-voices", revision="3aa81dc90fa03bbac332095ba85e1f705d495d13", local_dir="/tmp/piper", allow_patterns=["hi/hi_IN/priyamvada/medium/hi_IN-priyamvada-medium.onnx", "hi/hi_IN/priyamvada/medium/hi_IN-priyamvada-medium.onnx.json"])' \
    && mkdir -p /models/piper && mv /tmp/piper/hi/hi_IN/priyamvada/medium/hi_IN-priyamvada-medium.onnx /tmp/piper/hi/hi_IN/priyamvada/medium/hi_IN-priyamvada-medium.onnx.json /models/piper/ \
    && echo 'aa63bcf2cd493b55a450f280e23cf77f03afc9af7015e6e5acd43b652f166c88  /models/piper/hi_IN-priyamvada-medium.onnx' | sha256sum -c - \
    && echo '5efc0ccf7529f3528996d46e0fac1f969f681d44a8e55bfa6236ff8841b5d52d  /models/piper/hi_IN-priyamvada-medium.onnx.json' | sha256sum -c - \
    && rm -rf /tmp/piper
ENV HF_HUB_OFFLINE=1 ORT_DISABLE_TELEMETRY=1

COPY backend/app ./app

RUN useradd --system --uid 10001 --no-create-home sva
USER sva

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
