# backend/AGENTS.md

Stateless FastAPI service for speech, extraction and intent parsing. Root `AGENTS.md` (sections 3, 4, 6.3) and `SPEC.md` sections 7, 8 and 11 apply. Wire formats come from `contracts/` (see `contracts/AGENTS.md`); never define a parallel response shape here.

## Boundaries

- No patient database, no persistence, no request-body or transcript logging (`--no-access-log` is set; keep it).
- JSON responses use `sva_contracts` models or an `ErrorEnvelope` from `app.main.error`. Successful speech synthesis returns WAV. Never return exception text.
- Providers live behind `app/providers/registry.py` and report their own `state()`. The local Whisper provider starts in the API lifespan. Rules extraction (`providers/rules.py`) reports `ready` once loaded; it has no model or network dependency.
- Whisper decoding (#32, `providers/whisper.py`) is deterministic and bounded: `temperature=0.0` only (faster-whisper's default fallback list samples, so identical requests gave different transcripts), `beam_size=1`, VAD on, `condition_on_previous_text=False`, and `max_new_tokens=token_budget(samples)` (64 + 60 per second of clip, at most 440 per 30 s window) so a short clip cannot decode a loop up to 448 tokens. Compression ratio, log-prob and no-speech thresholds stay at the library defaults. `test_decoding_is_greedy_without_fallback_and_bounded_by_clip_length` checks the parameters.
- `POST /v1/extract` (`app/extract.py`, #13): JSON `ExtractRequest` (256 KiB cap, 415 for non-JSON, 422 for contract failures) in, `ExtractResponse` with `mode: "rules"` out, `Cache-Control: no-store`. Output is proposals only: no state, verification or writes. Every present or ambiguous value carries evidence that is the exact code-point span of the segment text at the request revision; never output a value that is not in the text. Unclear, hedged (`maybe`), conflicting or unsupported values are `ambiguous` with `value: null`; `SPEAKER_UNKNOWN` is copied from unlabeled segments, never inferred.
- `tts/local` is `providers/espeak.py` (eSpeak NG from Debian, version pinned in the Dockerfile). Text goes on stdin with the fixed argv `-v <voice> -s 140 --stdin --stdout`; never add `-m` (SSML) or put text in argv. Locale to voice map is `VOICES` (`en-IN` uses `en-gb`); `state()` is `ready` only if `espeak-ng --voices` lists every mapped voice. One synthesis at a time (second request gets `BUSY`), 15 s timeout, output must be a RIFF/WAVE.
- `POST /v1/intent` (`app/intent.py`, #19): JSON `IntentRequest` in (4 KB cap), `IntentResponse` out, `Cache-Control: no-store`, errors as `ErrorEnvelope`. Deterministic fixed phrase rules, no model and no state. Order: urgent (mirror of `apps/web/lib/plan/urgent.ts`, kept equal by `test_urgent_list_mirrors_the_web_list`), dose change, instruction-like text, write requests, clinical advice, then `QUERY_TODAY` / `QUERY_NEXT_APPOINTMENT` / `QUERY_CONSULTATION`, else `UNSUPPORTED` with `REPHRASE`. It must only emit those read-only intents; never add a rule that returns a write proposal without slots validation and client confirmation. Phrase cases live in `tests/intent_cases.json` and the web offline copy (`apps/web/lib/ayu/rules.ts`) runs the same file. Malayalam and Hindi query phrasings are approved by @nidheerakesh on 2026-11-30. `Health` has no intent field (frozen contract), so `/health` does not list it; the route is available whenever the API is up.
- `QUERY_CONSULTATION` (#20, "What did the doctor say?") has no slots (frozen contract), so a date or "which one" is resolved by the client. A follow-up question that also mentions the doctor stays `QUERY_NEXT_APPOINTMENT`; mixed with a today question it is `REPHRASE`. Malayalam and Hindi consultation phrasings are approved by @nidheerakesh on 2026-11-30.
- Cloud adapters stay `disabled` unless `ALLOW_EXTERNAL_PROVIDERS=true`, and are never a fallback for a failing local provider.
- `/livez` is process liveness (Compose healthcheck). `/health` is readiness and returns 503 until every mandatory provider is ready.
- Docs/OpenAPI routes are off. Do not expose the API port on the host.

## Commands

```sh
cd backend
python -m venv .venv && .venv/bin/pip install -r requirements.txt   # installs ../contracts/python
.venv/bin/python -m pytest -q   # real-eSpeak tests skip unless espeak-ng is installed
docker compose run --rm --no-deps -v "$PWD/tests:/src/backend/tests:ro" api python -m pytest -q -p no:cacheprovider tests/test_speak.py -k real   # from repo root, use backend/tests
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Docker builds from the repository root: `docker build -f backend/Dockerfile .`
