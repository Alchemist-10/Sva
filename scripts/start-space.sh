#!/bin/bash
# Runs API (loopback only) and web (:$PORT) in one container; exits if either dies so the host restarts it.
set -euo pipefail
cd /src/backend
uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log &
node /app/web/server.js &
wait -n
exit 1
