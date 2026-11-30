#!/usr/bin/env bash
# Pre-render fixed Ayu phrases (apps/web/lib/voice/phrases.json) with Meta MMS-TTS.
# Needs Docker and network on first run (pip, pinned model revisions). Models are
# cached in fixtures/audio/.hf-cache (git-ignored), shared with build_corpus.sh.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
docker run --rm \
  -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
  -e HF_HOME=/work/fixtures/audio/.hf-cache -e HF_HUB_DISABLE_TELEMETRY=1 \
  -v "$root:/work" -w /work \
  python:3.12.12-slim-bookworm \
  bash -c 'set -e
    pip install -q --disable-pip-version-check --root-user-action=ignore \
      --index-url https://download.pytorch.org/whl/cpu torch==2.15.0+cpu
    pip install -q --disable-pip-version-check --root-user-action=ignore transformers==5.23.0 numpy
    python -I scripts/render_phrases.py /work
    chown -R "$HOST_UID:$HOST_GID" apps/web/public/audio apps/web/lib/voice/phrases.manifest.json'
