#!/usr/bin/env bash
# Regenerate fixtures/audio/clips and manifest.json from fixtures/audio/corpus.json.
# Needs Docker and network on first run (apt, pip, pinned MMS-TTS model revisions).
# Models are cached in fixtures/audio/.hf-cache (git-ignored). Output is synthetic only.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
docker run --rm \
  -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
  -e HF_HOME=/work/fixtures/audio/.hf-cache -e HF_HUB_DISABLE_TELEMETRY=1 \
  -v "$root:/work" -w /work \
  python:3.12.12-slim-bookworm \
  bash -c 'set -e
    apt-get update -qq >/dev/null
    apt-get install -y -qq --no-install-recommends espeak-ng ffmpeg >/dev/null 2>&1
    pip install -q --disable-pip-version-check --root-user-action=ignore \
      --index-url https://download.pytorch.org/whl/cpu torch==2.15.0+cpu
    pip install -q --disable-pip-version-check --root-user-action=ignore transformers==5.23.0 numpy
    python -I scripts/build_corpus.py /work
    chown -R "$HOST_UID:$HOST_GID" fixtures/audio'
