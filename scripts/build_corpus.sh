#!/usr/bin/env bash
# Regenerate fixtures/audio/clips and manifest.json from fixtures/audio/corpus.json.
# Needs Docker and network for the first apt install. Output is synthetic only.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
docker run --rm \
  -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
  -v "$root:/work" -w /work \
  python:3.12.12-slim-bookworm \
  bash -c 'set -e
    apt-get update -qq >/dev/null
    apt-get install -y -qq --no-install-recommends espeak-ng ffmpeg >/dev/null 2>&1
    python -I scripts/build_corpus.py /work
    chown -R "$HOST_UID:$HOST_GID" fixtures/audio'
