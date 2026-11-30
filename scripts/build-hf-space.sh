#!/bin/bash
# Assembles the Hugging Face Space folder: space/app.py, backend, contracts and a static export of apps/web.
# Usage: bash scripts/build-hf-space.sh <out-dir>   (out-dir must not be on tmpfs; it holds a node_modules build)
set -euo pipefail
out=$(realpath -m "${1:?usage: build-hf-space.sh <out-dir>}")
repo=$(cd "$(dirname "$0")/.." && pwd)
work="$out.build"
rm -rf "$out" "$work"
mkdir -p "$out/contracts/python" "$work/apps" "$work/contracts"

# Static export from a copy: the /api route handlers cannot be exported, and app.py serves those paths instead.
rsync -a --exclude node_modules --exclude .next --exclude '.env*' --exclude 'app/api' --exclude tests "$repo/apps/web" "$work/apps/"
rsync -a --exclude node_modules "$repo/contracts/ts" "$work/contracts/"
sed -i 's/output: "standalone",/output: "export", trailingSlash: true,/' "$work/apps/web/next.config.ts"
grep -q 'output: "export"' "$work/apps/web/next.config.ts"
(cd "$work/apps/web" && npm ci --no-audit --no-fund && NEXT_TELEMETRY_DISABLED=1 npm run build)

cp -r "$work/apps/web/out" "$out/web"
cp "$repo/space/app.py" "$out/app.py"
rsync -a --exclude __pycache__ "$repo/backend/app" "$out/backend/"
rsync -a --exclude __pycache__ "$repo/contracts/python/sva_contracts" "$out/contracts/python/"
# gradio, spaces and huggingface_hub are preinstalled on the Space; gradio[mcp] picks pydantic (<=2.12.5); contracts go on sys.path.
grep -vE '^(#|$|\.\./|huggingface-hub|pytest|httpx|pydantic)' "$repo/backend/requirements.txt" > "$out/requirements.txt"
echo espeak-ng > "$out/packages.txt"
cat > "$out/README.md" <<'EOF'
---
title: Sva
emoji: 🩺
colorFrom: blue
colorTo: gray
sdk: gradio
sdk_version: 6.32.0
app_file: app.py
python_version: "3.12"
short_description: Voice-first care companion demo, synthetic data only
---

Sva is a voice-first healthcare prototype for India; Ayu is its companion. Synthetic data only; not a clinical product.
Care data stays in your browser (IndexedDB). Speech is transcribed and synthesized on this Space's CPU (Whisper base, eSpeak NG).
Source: https://github.com/moneytosms/Sva
EOF
rm -rf "$work"
echo "Space folder ready: $out"
