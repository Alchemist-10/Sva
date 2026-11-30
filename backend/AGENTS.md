# backend/AGENTS.md

Stateless FastAPI service for speech, extraction and intent parsing. Root `AGENTS.md` (sections 3, 4, 6.3) and `SPEC.md` sections 7, 8 and 11 apply. Wire formats come from `contracts/` (see `contracts/AGENTS.md`); never define a parallel response shape here.

## Boundaries

- No patient database, no persistence, no request-body or transcript logging (`--no-access-log` is set; keep it).
- Every response body is a `sva_contracts` model or an `ErrorEnvelope` from `app.main.error`. Never return exception text.
- Providers live behind `app/providers/registry.py`. A provider reports its own `state()`; do not mark a capability ready from outside it. The local Whisper provider starts in the API lifespan. TTS and rules extraction retain their honest placeholders until their implementations land.
- Cloud adapters stay `disabled` unless `ALLOW_EXTERNAL_PROVIDERS=true`, and are never a fallback for a failing local provider.
- `/livez` is process liveness (Compose healthcheck). `/health` is readiness and returns 503 until every mandatory provider is ready.
- Docs/OpenAPI routes are off. Do not expose the API port on the host.

## Commands

```sh
cd backend
python -m venv .venv && .venv/bin/pip install -r requirements.txt   # installs ../contracts/python
.venv/bin/python -m pytest -q
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Docker builds from the repository root: `docker build -f backend/Dockerfile .`
