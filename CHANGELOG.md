# Changelog

All notable changes to Sva. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/). Every merged PR adds one line under `Unreleased` (see `AGENTS.md` section 2, step 6).

## [Unreleased]

### Added
- Piper local voices for en-IN, ml-IN and hi-IN in the speech API, with eSpeak NG fallback and an `X-Sva-Voice` header naming the engine that spoke (#123).

- IndexedDB v8 (sync-ready records): 8 pre-created 1.0 stores, `STORE_REGISTRY` with sync modes, UUIDv7 `newId()`, per-device `deviceId` in `meta`, and `stamp()` (`createdAt`, `updatedAt`, `rev`, `deviceId`) on every repository write; v7 rows read unchanged (`apps/web/lib/db`).
- Ayu `concerned` state, pure `mapVoiceToAyuState` mapping, and a real-level `--level` meter (`lib/voice/level.ts`) driving mouth and gills; the fixed talk, pulse and flutter loops are gone (#128).

- OCR bake-off: synthetic en/ml/hi document set in `fixtures/documents/`, Tesseract.js and Azure harness in `scripts/ocr-bakeoff/`, results in `docs/research/ocr-bakeoff.md` (#164).
- Sva 1.0 planning package: rewritten `SPEC.md` (milestones M0 to M6, feature catalog, architecture, data, gates), `AGENTS.md` for stateless agents, `ROADMAP.md`, `GLOSSARY.md`, ADRs 0001 to 0015 in `docs/adr/`, research in `docs/research/`, Azure runbook and cost plan in `docs/deploy/azure.md`, `docs/learnings.md`.
- GitHub milestones, tracking issues and implementation tickets for Sva 1.0.
- `packages/db` (`@sva/db`): full server schema in Drizzle with the init migration, UUIDv7 `newId`, advisory-locked `migrate`, erasure registry and feature flag seeds (#106).
- `apps/server` (`@sva/server`): Hono scaffold with validated env, Drizzle client, `ErrorEnvelope` errors with `no-store`, redacting JSON logger, in-memory rate limiter, `/api/v1/livez` and `/api/v1/health`, and a Dockerfile (#107).
- `contracts/ts/src/server`: frozen v1 account-server contracts (me, subjects, care links and invites, shared summary, emergency card, SOS, push, Telegram, doses, inbox relay, donors, blood requests, admin) with `ServerErrorEnvelope`, `SERVER_SCHEMAS` and fixtures (#109).
- `apps/server`: Better Auth email OTP sign-in with bearer tokens and EdDSA JWKS, `can()`, transactional `audit()`, account erasure, verified admin seeding, mailers, and `GET`/`PATCH`/`DELETE /api/v1/me` (#108).
- `apps/server`: care circle API: register and erase subjects, single-use 72 h invites (6-digit code or link, HMAC at rest), accept, list, scope edits and revoke for care links, and `activeLinksWithScope` (#146).
- `apps/server`: SOS trigger and cancel (`POST /api/v1/subjects/:id/sos`, `POST /api/v1/sos/:id/cancel`) with a 5 s cancel hold, outbox fan-out to `receive_sos` caregivers, rate limits and audit, and `PUT /api/v1/subjects/:id/emergency-card` (#159).
- `apps/server`: shared summaries (`PUT`/`GET /api/v1/subjects/:id/summary`) and `GET /api/v1/circle` with per-scope field filtering, 24 h stale flag, active SOS, audit rows; `packages/db`: RLS backstop migration with the `sva_app` role on `shared_summaries`, `emergency_cards` and `care_links` (#149).
- `apps/server/src/notify`: notification outbox with idempotent enqueue, `SKIP LOCKED` worker with backoff and dead-lettering, channel registry, en/ml/hi templates, advisory-locked `scheduleEvery` and `outboxStats` (#151).
- Sva can be installed as an app, with an install guide and storage check (#118).
- `scripts/llm-eval`: reproducible Tier 0 vs Gemma 4 E2B eval harness (schema, evidence, field F1, null fidelity, intent safety, latency) with Tier 0 baseline in `docs/research/llm-eval.md`; Tier 1 outcome deferred until a device run (#188).
- `apps/web/lib/i18n`: typed per-feature catalogs, `t`/`createT`, `Intl` formatters, `LocaleProvider`; app shell strings in en/ml/hi (ml/hi unreviewed drafts), "Early access" tags replace "Demo"; `scripts/check-i18n.mjs` (#116).
- `contracts/ts/src/blood/compatibility.ts`: cited ABO/RhD donor compatibility table per component (`donorGroupsFor`) for donor matching, verified against NSBC 2022 and Lifeblood, with `docs/research/blood-compatibility.md` (#173).
- Choose screen and Ayu voice language at onboarding and in Settings (#117).
- Optional sign-in with an email code and a server account section; health records stay on the device (#119).
- Readings view with a plain line chart of your own entries (#139).
- 14-day per-medicine strip of reported doses (#140).
- Experience kit: steps, state views, coach marks, help sheet and motion tokens (#143).
- Care circle: invite family by link, QR code or code, join from an invite, and manage what each person sees or revoke their access (#147).
- Device builds and publishes the shared summary, and a "What your family sees" page shows what is shared, with readings as an opt-in (#148).
- Caregiver status pill on Today and on the person summary view (#150).

### Removed

- Hugging Face Space deployment pipeline (`space/`, `scripts/build-hf-space.sh`, `deploy-hf.yml`, `keepalive-hf.yml`, `docs/deploy-hf.md`), `apps/web/lib/hosting.ts`, and hosted-demo UI copy (#102).

### Changed

- `DESIGN.md`: updated to 1.0 early-access contract for animated Ayu states, readings, adherence strip, SOS/emergency card, caregiver status pill, inbox, documents and localization (#141).
- Product posture moves from hackathon demo to showcase product with invited testers; medical-safety rules unchanged (ADR 0001, 0014).
- Hackathon-era `AGENTS.md` issue protocol replaced by the cold-start ticket workflow (ADR 0015).
- The interim web edge sets the CSP and security headers, returns JSON errors for oversized requests and compresses responses (#104).
- Python CI, Dockerfile, and gates (`contracts/python`, `backend`) switched from `pip` to `uv` with `ruff` and `pyright`.
- The UI builds as a static export and calls the speech API through `apiUrl()`; Next.js proxy routes removed (#104).
- Onboarding, Settings and About copy moves from demo and hackathon wording to early access: "Early access: do not rely on Sva for medical decisions" on Onboarding and Settings, sample profiles labelled fictional, and About rewritten to list only shipped features and real limits (#103).
- Consultation screens translated into English, Malayalam and Hindi drafts (#131).
- Review and receipt screens translated, blocker messages included (#132).
- Today, medicines, doses, measurements and symptoms translated (#133).
- Visit preparation, appointments and the emergency card translated (#136).
- Today shows the next dose, a since-yesterday line and clearer empty states (#138).

## [1.0.0-hackathon] - 2026-12-01

Hackathon build for Scaler x Wispr Flow "India Runs on Voice", extended through 2026-12-09.

### Added

- Consented consultation recording, local transcription (faster-whisper base for English, AI4Bharat IndicConformer for Malayalam and Hindi), editable transcripts with revisions.
- Rule-based extraction of medication, follow-up and measurement proposals with evidence spans in English, Malayalam and Hindi; field-by-field verification; versioned medication plans and corrections.
- Today view with dose occurrences, self-reported adherence, snooze, measurements, symptoms, follow-ups and notes; pre-visit summary; export, delete and reset.
- Ask Ayu by voice or text with deterministic intents, on-device fallback rules, readback in the profile language, urgent phrase handling (112 message).
- Prepared visit questions with transcript evidence matched by a local multilingual E5 model; visit recaps; checklist tasks from visits; emergency card.
- Optional Sarvam cloud speech with explicit consent; eSpeak NG local speech output.
- Shared contracts in `contracts/` (Pydantic and Zod) with drift checks; CSP, skip link, bundled Indic fonts, print styles.
- Hugging Face Space deployment, GitHub Pages landing site, pitch deck and demo video.
