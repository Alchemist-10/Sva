# contracts/AGENTS.md

Shared wire and evidence contracts (schema version `1.0`) for the web app, the FastAPI service and the local domain store. Root `AGENTS.md`, `SPEC.md` §6 to §7 and `DESIGN.md` still apply; this file only adds local rules.

## Layout

| Path | Purpose |
| --- | --- |
| `python/sva_contracts/models.py` | Pydantic v2 models. Canonical source for the JSON Schema export. |
| `ts/src/index.ts` | Zod 4 mirror. Same names, same rules. |
| `fixtures/cases/*.json` | Shared cases: `{schema, valid, why, data}`. Both runtimes must agree on `valid`. |
| `fixtures/transitions.json` | Every candidate state pair and whether it is allowed. |
| `schema/*.schema.json` | Generated JSON Schema. Never hand-edit. |

## Rules

- Change Python and TypeScript in the same commit, add or update fixtures, then run both suites. A contract change without a fixture is incomplete.
- Every key is required. Express unknown clinical values as `null` or field `status: "missing" | "ambiguous"`; never by omitting a key, defaulting a unit, or inventing a date or time.
- Objects are strict: unknown keys are rejected (blocks fabricated `confidence`, smuggled `profileId`, injected `write` actions). Python uses strict mode, so `"1"` is not a number and `"true"` is not a boolean.
- Evidence offsets and all text length limits count Unicode code points. In TS use `cpLen` / `cpSlice`, never `.length` or `.slice` on transcript text. Regexes use `[0-9]`, not `\d` (Python's Rust regex matches Indic digits with `\d`; JS does not).
- Revision semantics: a transcript starts at revision 1 and increments on every edit. Evidence must name the current revision and match the transcript text exactly at its offsets (`ConsultationReview` enforces this).
- Speech providers never attribute speakers (`TranscribeResponse` rejects non-`unknown`). Only a user label sets `doctor` / `patient`.
- `CandidateRecord` in `verified` or `applied` must be clinician-attributed, have no ambiguous critical field and no `CONFLICT` / `UNSUPPORTED_SCHEDULE` flag, list every critical field in `attestedFields`, and include name, dose, frequency and a timing. `twice_daily` needs exactly two `explicitTimes`; `daily` / `weekly` allow at most one. In a `ConsultationReview`, every evidence span of a verified record must sit in a user-labeled `doctor` segment. These are floor checks; the domain layer still owns transitions, idempotency and commits.
- Verified fields may carry `origin: "user_edit"` with no evidence (manual entry from a prescription, #12). The domain layer decides when that is acceptable.
- Integers must be JSON integers within 0..2^53-1. Python rejects `1.0`; serialize counts and offsets without a fraction (relevant for any LLM adapter).
- Free text must be well-formed Unicode (no lone surrogates).
- Intent results are typed slots only. No free-form tool names, database ids (refs are short opaque ids from `allowed`), or write payloads.
- Bump `SCHEMA_VERSION` for any breaking change and record it in `docs/decisions.md`.

## Commands

```sh
# Python (3.12+)
cd contracts/python
uv venv && uv pip install -r requirements.txt
uvx ruff==0.17.6 check --config ../../ruff.toml .
uvx pyright==1.1.414 --pythonpath .venv/bin/python sva_contracts
.venv/bin/python -m pytest -q
.venv/bin/python export_schema.py      # after changing models; the drift test fails otherwise

# TypeScript (Node 22)
cd contracts/ts
npm ci                                  # .npmrc sets legacy-peer-deps (npm crashes on vitest's optional browser peers otherwise)
npm run typecheck && npm test
```

## Consuming

- Backend: `pip install ../contracts/python` (or copy `contracts/python` into the image and install it), then `from sva_contracts import TranscribeResponse`.
- Web: depend on `"@sva/contracts": "file:../../contracts/ts"` and add it to Next `transpilePackages`; the package ships TypeScript source.
- Docker build contexts must include `contracts/` (root context or `additional_contexts`).

## Account-server contracts (TypeScript only)

`ts/src/server/**` holds the v1 wire contracts shared by `apps/server` and `apps/web` (me, subjects, invites, links, shared summary, emergency card, SOS, push, Telegram, doses, inbox relay, donors, blood requests, admin). FastAPI never handles accounts (ADR 0007), so there is no Python mirror and they are not in `SCHEMAS` or `fixtures/cases/`.

- Fixtures: `ts/tests/fixtures/server/<Schema>.json` as `{schema, cases: [{valid, why, data}]}`; tested by `ts/tests/server-contracts.test.ts`, which requires a valid and an invalid case for every `SERVER_SCHEMAS` entry and checks every object is strict.
- Server entity ids use `AnyUuid` (v4 or v7, lowercase); the root `Uuid` stays v4-only.
- Files under `server/` must not import `../index.ts` at module load: the root re-exports this folder, so hoisting would evaluate them first. `ServerLocale` and the first twelve `SERVER_ERROR_CODES` duplicate root values and a test keeps them equal.
- Readings, labels and card fields are carried as the user entered them. There is no field for ranges, flags or interpretation, and dose status uses `not_reported`, never `missed`.
- `src/blood/compatibility.ts` is reference data with a lookup function, not a wire contract; it lives here so the server and web share one copy.
