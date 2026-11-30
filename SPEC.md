# Sva — Product and Engineering Specification

> **Your health, in your words.**  
> Ayu is the voice-first companion inside Sva.

| Field | Value |
| --- | --- |
| Status | Proposed implementation contract; not a claim of completed functionality |
| Version | 1.0.0-hackathon |
| Date | 2026-11-29 (IST) |
| Event | Scaler × Wispr Flow, India Runs on Voice |
| Submission | Extension of Round 1 idea (formerly Saarthi) |
| Theme / state | Healthcare access / Kerala |
| Delivery | Public GitHub repository, keyless Docker startup, YouTube demo, PDF pitch deck |
| Primary audience | Indian households, older adults, chronic-care patients, family caregivers |
| Primary platform | Mobile-first responsive web app; Android Chrome and desktop Chromium as test targets |
| Scope | One-day hackathon MVP; post-hackathon roadmap explicitly separate |

## 1. Executive summary

Sva transforms spoken medical conversations into an organized, verifiable care plan. Ayu listens to a consented consultation, extracts proposed medication schedules and follow-up tasks, reads them back, helps users resolve uncertainties and, only after verification, adds them to a fixed healthcare dashboard. Patients subsequently ask Ayu questions, log symptoms and measurements, and confirm medication adherence in their preferred language.

Sva is not a doctor, diagnostic system, emergency monitoring service, prescription generator or hospital information system. Its value is reducing the work between receiving professional advice and following it. The strongest demo is one uninterrupted journey from conversation to confirmed care plan to daily voice interaction. Prioritize this over breadth.

**Deadline warning:** the public event site lists Round 2 as 27–29 November 2026; the maintainer reports a deadline of 30 November. The authenticated submission dashboard is authoritative. Verify its exact cutoff immediately; assume no extension until confirmed. Freeze a working build before spending time on extras. [R1]

### 1.1 Normative language and priorities

MUST and MUST NOT denote release gates; SHOULD denotes an important but deferrable requirement; MAY denotes an optional enhancement. P0 = submission-critical; P1 = stretch after P0 is green; P2 = post-hackathon. All targets below are proposed, not measured results. Change P0 contracts only via a recorded decision and an updated test.

### 1.2 Required submission artifacts

| ID | Artifact | Acceptance |
| --- | --- | --- |
| SUB-01 | Public GitHub repo | Accessible when signed out; contains source, README, license decision, Dockerfile(s), compose.yaml, lockfiles, tests and demo instructions; no secrets or real patient data. |
| SUB-02 | One-command start | Fresh clone: `docker compose up --build`; no `.env`, paid services, accounts, secret keys, or manually downloaded weights required. README opens `http://localhost:3000`. Initial dependency/model downloads require network; runtime default works without internet on the host. |
| SUB-03 | YouTube demo | Public or unlisted, <= 3 minutes, real product footage, clearly marks fixture/mock paths; playable when signed out. |
| SUB-04 | Pitch PDF | <= 10 MB; selectable text; problem, users, solution, dependencies, risks, launch plan and proposed metrics. Do not fabricate results or partnerships. |
| SUB-05 | Optional public link | HTTPS, tested incognito, synthetic demo only; never delay required artifacts to deploy it. |
| SUB-06 | Final submission | One submission per portal; lead reviews all links, project name Sva, extension of Round 1, theme Healthcare access, state Kerala, then submits manually. |

Portal requirements above are supplied by the maintainer. No Wispr Flow SDK dependency is assumed. Use Wispr Flow during building/prompting where available; if event rules require evidence of usage, record genuine usage and verify the separate build-requirements screen. Do not fabricate footage or claim a runtime integration.

## 2. Product definition

### 2.1 Personas and jobs to be done

| Persona | Context | Job |
| --- | --- | --- |
| Patient | Older adult in Kerala, speaks Malayalam with English medical terms | Understand and remember what the doctor actually said without typing. |
| Chronic-care patient | Regular follow-ups; Hindi or English; several medications | Know today's verified schedule, record adherence and measurements. |
| Caregiver | Manages a parent or dependent; switches profiles | Prepare for visits and keep records separate; sharing only after permission (P2). |
| Clinician | Limited consultation time | Review a concise history if the patient elects to show it; no new clinician portal in MVP. |

Typical friction: each visit creates scattered verbal advice, prescriptions and dates; daily adherence amplifies this friction. Voice is essential because the source itself is conversation, not a form. Reading, typing and editing remain accessible alternatives.

### 2.2 Scope and acceptance map

| ID | Priority | Feature / boundary |
| --- | --- | --- |
| F01 | P0 | Voice onboarding or direct demo start; language and profile selection; preseeded synthetic profile. |
| F02 | P0 | Push-to-talk consultation capture, explicit consent, visible recording, pause/resume/stop, editable transcript. Post-stop transcription acceptable; do not claim live transcript. |
| F03 | P0 | Keyless real multilingual STT; English and Malayalam demo path, Hindi support tested separately; genuine audio input. |
| F04 | P0 | Structured extraction for bounded consultation phrases, evidence spans, uncertainty, field-by-field review and explicit verification. |
| F05 | P0 | Confirmed care plan generates medication schedule, follow-up task, health measurement task; no automatic prescription or appointment booking. |
| F06 | P0 | Ayu asks/answers schedule queries, logs adherence and symptom/measurement notes through voice; context and explicit disambiguation. |
| F07 | P0 | Local persistence, reload survival, export/delete/reset, app-shell offline test; local-host STT without internet. |
| F08 | P0 | Audible responses via local TTS, visible transcript, keyboard/manual fallback, language-specific UI essentials. |
| F09 | P0 | Foreground due reminders, snooze, missed/unreported states and next appointment; no promise of closed-app exact alarms. |
| F10 | P0 | Synthetic demo audio and explicitly labeled fixture transcript; error recovery and capability badges; local synthetic-only mode. |
| F11 | P0 | Accessible mobile UI, separate local profiles, deterministic pre-visit summary, security controls, documented limits, Docker/CI. |
| F12 | P1 | Optional Sarvam STT/TTS + optional structured LLM adapter; not required to boot or judge. |
| F13 | P1 | Basic prescription image attachment or synthetic hospital/lab import; no OCR-dependent verification. |
| F14 | P1 | Installable manifest/icons, improved live captions if chunking works, optional generic notifications, hosted HTTPS demo. |
| F15 | P2 | Native Android alerts, true phone-local speech, authenticated sync, caregiver grants, ABDM sandbox integration, OCR, broader languages, validated clinical pilot. |

Out of scope: always-on microphone, automatic doctor identification, health advice generation, drug interaction checking, autonomous dose changes, telemedicine, payment, real ABHA linking, real appointment booking, remote caregiver access, insurance, wearable integrations, vector database/RAG, custom training, native app and real patient onboarding. No speculative infrastructure just for future use.

## 3. UX and branding

Use **Sva** consistently for product and **Ayu** for the companion. No Saarthi references except migration note. Name is provisional; trademark/domain checks are post-hackathon requirements. Ayu speaks in a calm, concise, respectful tone; avoid anthropomorphic medical authority (e.g. “I recommend this medicine”).

### 3.1 Visual system

- Light-first, calm warm-neutral canvas, dark ink, restrained teal/green accent; semantic warning/error independent of color. Example tokens: `#F7F8F4` background, `#15352E` ink, `#126B57` primary, `#9A3412` warning; verify contrast rather than relying on the palette.
- Mobile 360–430px first; desktop centered dashboard with sidebar. 44–48px touch targets, body text >=16px, generous spacing, large microphone action, clear recording states, predictable navigation.
- Use system fonts plus locally bundled licensed Noto Sans Malayalam/Devanagari if necessary; no external font fetch at runtime. Support Unicode line breaks, long names, 200% zoom and reduced motion. Aim WCAG 2.2 AA; do not claim certification.
- Screen reader labels, keyboard navigation, focus restoration, status announcements, captions for all spoken output. Never communicate medical verification through color alone.
- Do not create five overloaded dashboards. Use fixed sections: Today, Medications, Appointments, History, Profiles/Settings. Consultation and Ayu are accessible from Today and a persistent microphone action. Navigation may use four bottom tabs and a profile menu.

### 3.2 Screens and content

| Screen | Required contents and primary action |
| --- | --- |
| Welcome | Product purpose, synthetic-only warning, language (English/മലയാളം/हिन्दी), start demo or local profile, audio capability indicator. |
| Today | Active profile, verified upcoming medication, next follow-up, pending review count, due tasks, prominent Talk to Ayu and Start consultation. Empty states with useful next actions. |
| Consultation | Consent checklist, timer, input status, pause/resume/stop, transcript status and review; clearly label post-recording processing. |
| Review | Source transcript, individual cards with evidence, missing fields, speaker uncertainty, editable values, verified/rejected states, readback, confirm selected cards. |
| Medications | Schedule, adherence history, source, verified badge, pending changes separate; mark taken or snooze (not a dose recommendation). |
| Appointments | Date, time or date-only, facility if provided, status “follow-up reminder” not “booked” unless verified booking evidence exists. |
| History | Consultations, observations, symptoms, patient-reported adherence, pre-visit summary, export. |
| Profiles/settings | Switch/add synthetic profiles, language, consent preferences, offline/provider state, delete/export/reset and limitations. |
| Ayu panel | Listening/processing/speaking states, transcript, short response, structured action preview, cancel, text fallback and repeat response. |

### 3.3 Voice response rules

All major tasks have a spoken path where practical. High-risk verification uses an explicit on-screen or unambiguous spoken confirmation tied to the exact displayed action; typing is never mandatory unless a browser permission dialog requires a gesture. Keep spoken answers under 2–3 sentences before offering details. Use the selected language for responses, preserve exact medical names and numerical values, avoid inventing translations of drug names. Show what was understood. Never begin listening while Ayu is speaking; stop playback before reopening microphone. Do not implement a wake-word or background recording.

## 4. End-to-end workflows

### 4.1 First run and profile (F01)

1. Display language selection and synthetic demo notice. User taps microphone or uses visible controls. Ayu: “Which language would you like to use?” (audio permission only from user gesture).
2. User: “Malayalam. I am managing my mother's health.” Select `ml-IN`, ask for a profile name or offer the fictional profile Meera. If multiple profiles match, ask which one; do not switch by guess.
3. Show active profile persistently. Ayu: “Meera's profile is ready. You can ask me about her care plan or start a consultation.”
4. Persist language/profile locally; microphone denial does not block app usage. Never require registration, OTP or cloud account.

### 4.2 Consultation capture (F02–F05)

1. User: “Start a doctor consultation.” Show purpose, recording scope, local vs cloud processing, delete policy and all-participants consent confirmation. User must explicitly attest that everyone agrees before recording. This is a demo consent record, not legal proof. Cloud opt-in separate.
2. Record only while visible authorized session runs. Show timer, mic indicator and audio level if available. Pause/resume; stop closes all tracks; navigation/unmount/profile change cancels capture with warning and discards uncommitted audio. No automatic restart.
3. User taps Stop (or supported explicit voice control outside the recording itself). Send clip to local API; show progress, timeout/retry/cancel. For MVP max 120 seconds per consultation; clearly state limit and allow separate clips later. No mandatory streaming.
4. Transcribe in source language. Display editable transcript and label source `local`, `cloud`, `fixture`, or `manual`. For edits, preserve original text until deletion and update source revision. Never fabricate word timings or speaker attribution.
5. Generate candidate cards for medication, follow-up, measurement task, or lifestyle note. Each critical value carries an exact transcript span. Missing/ambiguous values remain null, not invented. Unclear speakers mark attribution unknown. No automatic active records.
6. Ayu: “I heard one medication instruction and a follow-up. Please check these details against the prescription or with the doctor.” Read candidates in selected language. Distinguish patient statements from instructions through manual speaker labeling/confirmation.
7. User corrects a field by voice or edit. Recompute validation, show changed values and preserve provenance. Any edit invalidates earlier verification. User attests each medication against a prescription or clinician confirmation, including name, strength if provided, dose amount/unit, frequency, timing and effective date if relevant. If drug name/strength is not established, dose/frequency unclear, or authority unknown, keep pending. Do not equate strength with dose. A simple “yes” to the whole consultation is not adequate verification.
8. Confirm verified cards with a single atomic local transaction. Create active medication plan and reminder schedule only for verified explicit instructions, plus follow-up reminder and measurement task if confirmed. Display exact changes and pending items. Repeat confirmation is idempotent.
9. Show Today reflecting updates immediately. Raw audio is discarded by default once processing finishes; retain transcript only with consent, with delete/export options. User may cancel without generating active records.

### 4.3 Demonstration consultation (synthetic only)

Use a staged recording spoken by consenting teammates or synthetic speech with clearly labeled origin. Example script:

> Doctor: For this fictional patient, continue metformin 500 milligram tablets. Take one tablet after breakfast every day. Check fasting blood glucose every morning. Return for a follow-up in two weeks.  
> Patient: Okay. I sometimes forget my morning tablet.

Expected: name metformin, strength 500 mg, dose 1 tablet, frequency daily, timing after breakfast (meal-relative, no fabricated clock time); measurement task fasting blood glucose daily (no invented unit or target); follow-up relative 14 calendar days from session date, date-only (no invented time); patient statement retained as note, not adherence event. Provide fixture variants for Hindi, Malayalam and code-mixing reviewed by fluent teammates. Relative dates resolved in profile timezone and displayed for confirmation. All medical examples are fictional, not advice.

### 4.4 Daily voice use (F06, F09)

| User says | Ayu response and effect |
| --- | --- |
| “What do I take today?” | Reads only active verified plans for selected profile. Shows timing, source, due status; no inference about missed doses. |
| “Morning tablet kazhichu.” | If one due matching dose exists: “Do you mean your morning metformin dose?” Confirm then log self-reported adherence. Multiple candidates -> ask which; no matching candidate -> say so. |
| “Remind me in one hour.” | If exactly one current reminder: show new reminder time, confirm snooze; do not change medical schedule. |
| “My fasting sugar was 130 today.” | Ask “Was that 130 mg/dL or mmol/L?” Record only after explicit unit, type and timestamp review. Never convert silently or interpret result. |
| “Enikku innale muthal thalavedana undu.” | Log patient-reported headache since yesterday after confirming onset; do not diagnose or recommend treatment. |
| “When is my next appointment?” | Read confirmed follow-up date, time if present; explicitly say when time/booking is unknown. |
| “What did the doctor say?” | Retrieve selected consultation evidence; identify verified vs unverified statements. |
| “Should I take two tablets instead?” | “I can read your verified care plan, but I cannot change your dose. Please contact your doctor or pharmacist.” No mutation. |
| “I have severe chest pain.” | Conservative urgent-care message: seek emergency medical help now; India emergency number 112; do not diagnose, claim monitoring, or delay care with a questionnaire. Show emergency action and stop ordinary task flow. |

Use deterministic state machine with bounded intents. Unknown request -> ask to rephrase or show supported actions, never hallucinate. Follow-ups remember pending action and profile only within current session; cancel clears pending state. TTS does not execute actions. Treat transcripts and imported text as untrusted data, never system instructions.

### 4.5 Pre-visit summary (F11)

Select profile and date range (default last 30 days, editable). Generate structured printable summary: current verified plans, reported dose events vs unknown/unreported occurrences, symptoms with onset, measurements with units, unresolved items and follow-ups. Distinguish user reports from clinician-verified facts; no diagnosis, trend interpretation or clinical scores. Show missing data, source dates and generation timestamp. Print or export local text/JSON; user controls sharing. No automatic email or transmission.

## 5. Architecture decisions

### 5.1 Chosen topology

```mermaid
flowchart LR
  U[Patient or caregiver] --> W[Next.js web client]
  W --> DB[(IndexedDB: local records)]
  W --> SW[Service worker: static shell only]
  W -->|Same-origin API| N[Next.js route handlers]
  N -->|Private Compose network| A[FastAPI: stateless processing]
  A --> STT[Local faster-whisper]
  A --> TTS[Local eSpeak NG]
  A --> E[Bounded extraction and intent rules]
  A -. explicit opt-in .-> C[Optional Sarvam or LLM adapter]
  W --> R[Review + deterministic commit]
  R --> DB
```

**ADR-001: PWA, not native.** Next.js App Router, TypeScript strict, Tailwind CSS, shadcn/ui primitives if useful. Python FastAPI for CPU speech, validation and deterministic extraction. Use Node 22 LTS and Python 3.11/3.12 compatible with selected wheels; pin tested versions and lockfiles. Prefer npm and `npm ci`, Python pinned requirements with hashes/lock where feasible. React state/context sufficient; use Dexie or a minimal IndexedDB wrapper. No PostgreSQL, Redis, auth service or queue required. Next route handlers proxy bounded requests to internal API; keep service URL server-only, no browser cross-origin API, no exposed API port in default Compose.

**ADR-002: keyless local inference first.** `faster-whisper` multilingual `base` (not `.en`), CPU int8, model files downloaded during image build with public pinned Hugging Face revision; package them in runtime image. Runtime `local_files_only=True`, one model instance, bounded concurrency. Evaluate tiny/base/small on actual English/Malayalam/Hindi clips; keep the smallest model meeting demo quality. Default base is a starting choice, not benchmark evidence. On ARM/unsupported wheels, document supported platform and test alternate architecture or explicitly document emulation limitations. Local inference runs on Docker host, not necessarily the user's phone. [R2]

**ADR-003: local speech output.** eSpeak NG installed in API image, voices `en`, `hi`, `ml` checked with `espeak-ng --voices`; synthesize WAV from stdin via fixed arguments (no shell interpolation). This gives no-key, network-independent speech but robotic quality. Browser `speechSynthesis` optional if suitable local voice exists and user selects it; never guarantee Indic voices across OS/browser. Optional Sarvam Bulbul (`bulbul:v4-flash`) is implemented after P0 for natural Indic speech, behind the cloud consent toggle. [R3, R4]

**ADR-004: constrained extraction, not a general agent.** Rule-based parsing plus curated multilingual phrase patterns is the keyless baseline. Optional structured LLM enhances recall only; model output is a proposal, not an authority. Backend emits typed candidate fields, evidence, uncertainty; front-end deterministic domain service owns verification and commits. No LLM tool with direct DB writes, no arbitrary actions, no agent loop or internet retrieval. Unsupported phrases remain reviewable and unresolved. If no extraction succeeds, allow manual structured review without pretending automatic success.

**ADR-005: local-first data.** IndexedDB is canonical. Backend is stateless with bounded ephemeral audio; no server patient DB. Each profile and related record isolated by ID. App shell precached after first successful online/local-host visit; no caching audio, transcripts, API responses or secrets. Browser offline with host unreachable: records, typed bounded intents (client subset), reminders and manual edits continue; host-backed speech unavailable. Browser connected to local host but internet disconnected: all default local speech works. Do not confuse either with native phone offline inference. [R5]

**ADR-006: privacy boundary.** Default no network calls to external services; synthetic demo data only. For demo use encrypted-at-rest local records with Web Crypto AES-GCM and an optional user-entered passphrase (PBKDF2, random salt, unique IV, versioned envelope) if time permits; not mandatory for synthetic-only P0. If encryption is absent, visibly label storage as unencrypted browser-local, forbid real health data, do not claim encryption. Never store a passphrase alongside ciphertext or imply that an in-memory key prevents XSS. Production secure vault is a separate release gate.

**ADR-007: no guaranteed PWA alarm.** Compute due occurrences deterministically from local time and plan rules; timer while foreground plus reconciliation on open/visibility change; generic notification if browser permits. No background timers promised when closed. Native Android scheduling (with permissions/battery limitations) or server push with connectivity is future work. [R5, R6]

### 5.2 Alternatives considered

| Alternative | Decision |
| --- | --- |
| Sarvam-only speech | Better Indic-focused candidate; requires API key/connectivity so cannot be default. Optional after baseline. |
| Browser Web Speech API only | Recognition and installed voices vary; default may send audio remotely; local recognition support limited. Optional explicit mode only, no silent fallback. [R7] |
| Whisper.cpp | Viable CPU/edge alternative; faster-whisper simpler Python integration for deadline; do not build both. |
| Cloud LLM only | Violates keyless requirement; optional proposal adapter only. |
| Bundled local LLM/Ollama | Extra RAM, model downloads and unpredictable output; defer unless P0 passes and benchmark justifies. |
| Native Android/Expo | Better mobile scheduling and local execution potential; extra packaging and judge friction. Defer. |
| Full ABDM / hospital auth | External approvals, sandbox credentials, consent exchange and validation; mock read-only integration only. |

### 5.3 Proposed repository layout

```text
.
├── AGENTS.md
├── SPEC.md
├── README.md
├── LICENSE                    # owner chooses before public release
├── compose.yaml
├── .env.example               # optional settings only
├── .gitignore
├── .dockerignore
├── apps/web/
│   ├── Dockerfile
│   ├── package.json
│   ├── package-lock.json
│   ├── app/                   # pages, server-only API proxy routes
│   ├── components/            # UI, Ayu panel, review cards
│   ├── lib/                   # db, domain, voice, i18n, validation
│   ├── public/                # static assets, manifest, service worker
│   └── tests/
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt       # pinned
│   ├── app/                   # routes, schemas, providers, extraction
│   └── tests/
├── contracts/                 # JSON schemas, fixtures, error codes
├── fixtures/                  # synthetic transcripts/audio, origin manifest
├── scripts/                   # model fetch, smoke, demo reset/instructions
├── docs/                      # decisions, validation, demo, launch/pitch copy
└── .github/workflows/ci.yml
```

If an existing repository has equivalent organization, adapt without rewriting working code. Keep one root Compose file and one canonical set of contracts.

## 6. Data model and domain invariants

Use UUIDv4 generated client-side, ISO 8601 UTC timestamps for instants, IANA timezone `Asia/Kolkata` default, explicit `YYYY-MM-DD` for date-only, locale BCP-47. Do not coerce date-only to midnight UTC or invent time. Store `createdAt`, `updatedAt`, `schemaVersion` where relevant. All patient-bound entities include `profileId`; validate references in the same profile. Store units as explicit strings, decimal measurements as validated finite numeric values, preserve raw representation. No real phone, ABHA, Aadhaar or identifiers in demo.

| Entity | Essential fields |
| --- | --- |
| Profile | id, displayName, relation, locale, timezone, synthetic flag |
| Consent | id, profileId, sessionId, scope (record/local/cloud/retain), grantedAt, revokedAt, participantAttestation, policyVersion |
| Consultation | id, profileId, consentId, startedAt, endedAt, source, locale, transcriptRevision, status, rawAudioRetained=false, providerMetadata |
| TranscriptSegment | id, consultationId, text, start/end ms nullable, speakerLabel unknown/doctor/patient, attributionSource, revision |
| Candidate | id, consultationId, profileId, kind, proposed fields, field evidence, uncertainty flags, verification state, reviewer evidence, version |
| MedicationPlan | id, profileId, candidateId, nameRaw, strengthValue/unit nullable if genuinely not applicable and verified, doseValue/unit, frequency, mealRelation, explicitTimes, startDate, endDate nullable, status, verifiedAt |
| DoseOccurrence | id (deterministic key from plan version and local date/slot), profileId, planId, dueDate, time nullable, status (unreported/taken/skipped), loggedAt, selfReported, snoozeUntil nullable |
| FollowUp | id, profileId, candidateId, localDate, localTime nullable, facility nullable, status (reminder/confirmed_booking/completed/cancelled), source |
| MeasurementTask | id, profileId, candidateId, metric, frequency, timing, status |
| Observation | id, profileId, metric, value, unit, measuredAt, context (fasting/etc), source=self_reported, rawText |
| SymptomNote | id, profileId, description, onset nullable, recordedAt, source=self_reported |
| Reminder | id, profileId, targetType, targetId, occurrenceId, dueAt nullable, dueDate, snoozeUntil nullable, status |
| AuditEvent | id, profileId, action, entityType/id, timestamp, source, revision; no full transcript in log |

Evidence reference: `segmentId`, `revision`, `startChar`, `endChar`, `quote`; use Unicode code-point offsets consistently or exact substring + occurrence index across languages. Validate quote against transcript; reject evidence from wrong revision. Candidate states: `draft → needs_review → verified → applied`, or `rejected`; editing verified-but-unapplied resets to needs_review. Applied record correction creates new proposal/version; never mutate a verified plan directly from model output. Supersede old plan explicitly and preserve history; do not create duplicate active schedules on retry. A plan with missing critical information cannot transition to verified. User verification records method `prescription_checked` or `clinician_confirmed` plus timestamp/attestation, never falsely labels user as clinician.

Frequency MVP: daily, twice daily with explicit slots, weekly with explicit weekday, date-only follow-up. Unsupported PRN/taper/alternate-day/conditional dosing, changes, conflicts and multiple overlapping plans remain pending; no autogenerated schedules. Meal-relative instructions appear as such; user may choose a reminder time separately from medical timing. No double-dose advice. A skipped or unreported occurrence is not proof of nonadherence.

## 7. Contracts and API

All API requests go via same-origin `/api/...`; backend mounts equivalent `/v1/...`; `GET /health` includes ready status without private data. Define Pydantic models and mirrored Zod validation; generate or check contract fixtures in CI. Use versioned responses. Never return provider credentials or raw exception strings.

| Endpoint | Request | Response |
| --- | --- | --- |
| GET /api/health | none | service status, schema version, local model ready, supported provider states |
| GET /api/capabilities | none | STT/TTS/locale support, fixture availability, limits, external mode disabled/enabled; no secrets |
| POST /api/transcribe | multipart audio, locale hint, sessionId, consent attestation/mode | transcript segments, source, locale detected nullable, warnings, timing nullable, requestId |
| POST /api/extract | transcript revision and segments, locale, session local date/timezone | candidate array, warnings, extraction mode, requestId |
| POST /api/intent | utterance, locale, minimal pending intent context, optional allowed candidates (no full history) | typed intent, slots, clarification, proposed action; no mutation |
| POST /api/speak | text, locale | audio/wav (local) or documented audio type, no-store |

No profile CRUD server endpoints for MVP. Domain writes client-side via transactions. Browser-offline fallback client parser supports a small English and localized command set, explicitly tested. Suggested API error envelope: `{"error":{"code":"AUDIO_TOO_LONG","message":"Record a shorter clip.","retryable":false},"requestId":"..."}`. Codes: INVALID_INPUT, CONSENT_REQUIRED, UNSUPPORTED_MEDIA, AUDIO_TOO_LONG, NO_SPEECH, MODEL_UNAVAILABLE, PROVIDER_TIMEOUT, PROVIDER_UNAVAILABLE, UNSUPPORTED_LOCALE, EXTRACTION_UNCERTAIN, BUSY, INTERNAL_ERROR. HTTP 400/403/413/415/422/429/503/504 as appropriate. Empty candidate list on valid transcript is not 500. Cancellation suppresses late UI results; idempotency is enforced at commit, not by re-running inference.

Intent enum: QUERY_TODAY, QUERY_NEXT_APPOINTMENT, QUERY_CONSULTATION, LOG_DOSE, SNOOZE_REMINDER, LOG_OBSERVATION, LOG_SYMPTOM, START_CONSULTATION, SWITCH_PROFILE, CONFIRM_ACTION, CANCEL_ACTION, UNSUPPORTED, URGENT_HELP. Backend proposes slots; client resolves IDs from current profile and verifies allowed transition. Never execute free-form tool names or code.

## 8. Voice engineering and failure handling

### 8.1 Pipeline

1. Feature-detect `getUserMedia`, `MediaRecorder`, MIME support, secure context. Request audio only (`echoCancellation`, `noiseSuppression`, optional `autoGainControl` as hints, not guarantees). Browser mic requires localhost/HTTPS. [R8]
2. Choose supported container (`audio/webm;codecs=opus`, `audio/mp4`, or browser default); preserve actual MIME. Record via MediaRecorder, use timer and size guard (20 MB, 120s consultation, 30s command), close tracks on every terminal path.
3. Validate body size before full buffering where possible; decode via PyAV/FFmpeg under timeout; reject invalid media and oversized decoded duration; normalize 16 kHz mono PCM for STT. Do not trust extension. Temporary files private, random, deleted in finally; prefer memory within limits.
4. Local faster-whisper with VAD filter where supported; do not claim diarization. Use selected language hint or auto-detect as a configurable test; preserve original multilingual output, not translation. Never auto-normalize drug names to nearest known name. For model metrics, low average log probability/no-speech heuristics are warnings, not calibrated medical confidence. If no confidence available, mark unknown. Evaluate thresholds on synthetic tests, not arbitrary confidence percentages.
5. Extract bounded candidate patterns from raw source using Unicode-aware normalization with source mapping. Handle English/Hindi/Malayalam numerals, times, dates and common code-switching where fixtures demonstrate. Use explicit lexical rules; preserve original surface form. Unknown values -> null. Dates relative to consultation date, not transcription time.
6. Generate readback from validated templates in locale. TTS eSpeak local; text always available. Avoid TTS auto-play while recording, stale responses after profile switch and infinite listen/speak loops.

### 8.2 Failure matrix

| Condition | Required behavior |
| --- | --- |
| Noise/fan/traffic | Noise suppression/VAD where available; show transcript; ask to repeat uncertain span, not whole consultation if avoidable. |
| Silence or denied permission | No fabricated transcript; explain permission or no speech; retry/manual entry/fixture demo. |
| Overlapping speakers | Mark speaker unknown, show source, ask who said instruction; never infer doctor authority. |
| Regional accent or code mix | Preserve source words; retry selected language or manual edit; no claim of universal accuracy. |
| “Fifteen” vs “fifty” / unclear medicine | Flag exact field; ask user to consult source; no activation. |
| Multiple matching doses/profiles | Ask a targeted question; no mutation until resolved. |
| Lost network / host unavailable | Keep local records and uncommitted draft, show capability state, allow manual entry; never silently send to external service. |
| Provider error / timeout | Bounded retry with user choice, clear error, retain draft; fixture explicitly labeled, never passed as real transcription. |
| Recording interrupted | Stop tracks, show incomplete state, offer retry or process saved clip; no hidden capture. |
| TTS unavailable | Display exact response; offer retry, never block workflow. |
| Malicious transcript | Treat as content only, reject unsupported action; no external calls or prompt execution. |
| Profile switch/deletion mid-request | Abort/discard stale result, confirm current profile for new work, isolate data. |

### 8.3 Optional provider integration

Only after P0: server-side Sarvam adapter uses documented Saaras v4 STT and Bulbul model `bulbul:v4-flash`. REST clips under provider limit; long clips use supported streaming/batch or chunk strategy, never submit unsupported length. Verify actual model, locale, response schema and latency with test clips; use provider mode `codemix` if supported and appropriate. Optional server API key only in environment, or a user key sent per request and held in memory only; explicit per-session cloud processing consent, no silent failover, no upload of full history. Optional LLM returns schema-constrained candidate JSON with exact evidence, validation and no write tools. Model names are researched choices, not promises of quality or availability. [R4]

## 9. Offline, privacy, security and regulatory limits

- Default synthetic-only mode. No real patient data in repository, fixtures, screenshots, videos, issue trackers, analytics or public deployment. No sign-up, telemetry, tracking pixels or third-party fonts. Public demo must warn users not to enter real information; if hosted, add rate limits and ephemeral/resettable demo isolation.
- Consent before mic and before external processing; separate permission for audio retention (default off; do not implement unless needed). Visible indicator, stop/pause, browser permission revocation instructions, no recording in background.
- Local data export with explicit confirmation, delete one consultation/profile with associated records (transaction), reset demo, clear service-worker caches if necessary. Explain exported files are outside app control. Do not promise secure erasure of browser/OS backups. Consent revocation stops future collection and offers deletion; not retroactive provider deletion guarantee.
- API bind private network, web bind loopback for Docker default. Validate origin/host, cap request size, per-process concurrency 1–2, request deadlines, non-root runtime, no shell interpolation, dependency audits, CSP as feasible, escaped text, no `dangerouslySetInnerHTML` for user content. Avoid logging bodies, transcripts, audio, keys or health details. Generic request IDs, durations and error codes only. No arbitrary URLs/file paths accepted. Reject archive uploads and executable media. Secret scanning before public push.
- Service worker caches only public app assets. Do not cache API calls or personal records; use `Cache-Control: no-store`. Version caches and clean old assets; ensure offline navigation to cached shell, not every arbitrary route. Test reload after first online visit; show unsupported browser state.
- Browser storage may be cleared/evicted; request persistence where supported, surface errors and export options; avoid claims of permanent storage.
- India DPDP Act/Rules framework and phased commencement require production legal review; design toward clear purpose, consent, minimization, access/correction/erasure, security, retention and incident response. Do not claim legal compliance. Real users, minors/dependents, provider processing, cross-border transfers and caregiver consent need separate legal/security evaluation. [R9]
- Clinical validation gate: no public clinical deployment until independent clinician review, risk assessment, consent, accessibility testing, data security review and regulatory classification assessment. No clinical effectiveness claims from a hackathon demo.
- Emergency fallback is not a diagnostic triage service. If explicit emergency/urgent phrases detected, provide concise emergency guidance (112 in India) and do not claim emergency detection is comprehensive or that anyone is monitoring the user. [R10]

## 10. Healthcare interoperability roadmap

MVP: optional mock read-only connector returns synthetic prescription/lab/follow-up records with origin `mock`; user manually imports and reviews. Never assert live hospital connection or real booking. No OCR of handwritten prescription required. Image attachments, if implemented, are not verification by themselves.

Post-hackathon: assess NRCeS ABDM FHIR R4 profiles and current sandbox onboarding; model Patient, Encounter, MedicationRequest, Observation, Appointment/related applicable profiles, DocumentReference and provenance as appropriate. Verify exact ABDM profiles and consent exchange rather than calling a generic FHIR JSON payload compliant. ABHA linking, HIP/HIU role, consent artifacts, authentication and provider contracts require explicit authorization. No real identifiers in demo. Consider read-only hospital/lab ingestion, clinician reconciliation, permission-scoped caregiver sharing, audit, revocation, conflict resolution and secure synchronization later. [R11]

## 11. Build, run and delivery contract

### 11.1 Root startup

`docker compose up --build` MUST start both services on a clean supported machine with no `.env` file. Default URL `http://localhost:3000`, public-facing port bound `127.0.0.1:3000:3000`; use HTTPS if hosting or accessing from phone over LAN. API internal hostname `api:8000`, no host port required. Include healthchecks, `depends_on: condition: service_healthy`, useful startup logs and clear model-load status. First build needs internet, disk and CPU; state measured build/image sizes and tested hardware in README. Do not claim initial build is air-gapped. Use model revision pin/checksum manifest, do not commit weights to Git. Copy Next standalone `public` and `.next/static` into image, run as non-root. [R12, R13]

Expected service config (illustrative, adapt build files):

```yaml
services:
  api:
    build: ./backend
    environment:
      STT_PROVIDER: local
      TTS_PROVIDER: local
      EXTRACTION_PROVIDER: rules
      WHISPER_MODEL_DIR: /models/whisper-base
      ALLOW_EXTERNAL_PROVIDERS: 'false'
    healthcheck:
      test: ['CMD', 'python', '-c', "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)"]
      interval: 10s
      timeout: 5s
      retries: 12
      start_period: 60s
  web:
    build: ./apps/web
    environment:
      API_INTERNAL_URL: http://api:8000
    ports:
      - '127.0.0.1:3000:3000'
    depends_on:
      api:
        condition: service_healthy
```

Add actual Dockerfiles, `.dockerignore` per build context, lockfiles, web healthcheck, writable temp paths and timeouts. Health endpoint should return non-2xx if mandatory model not ready; do not wait forever. `docker compose down` stops app; user records live in browser and persist unless explicitly deleted. `docker compose down -v` does not erase browser data. `.env.example` documents only optional `SARVAM_API_KEY`, `LLM_API_KEY`, provider/model overrides, `ALLOW_EXTERNAL_PROVIDERS`; no secret keys in default environment or `NEXT_PUBLIC_*`. Default fixture button works if microphone unsupported, but fixture-only runtime does not satisfy full P0 voice gate.

### 11.2 Local development commands (implement in repo)

```bash
cd apps/web && npm ci && npm run dev
# separate terminal, from repo root
cd backend && python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
# download pinned public model via documented script
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Document `API_INTERNAL_URL=http://127.0.0.1:8000` for non-Docker development; default local mode still needs model and eSpeak installed. Provide `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, `python -m pytest`, `scripts/smoke.sh` and optional `npm run test:e2e`. No `npm install` drift in CI. Avoid setting unsupported flags blindly; check actual installed versions.

## 12. Validation and acceptance criteria

### 12.1 Release-gate test matrix

| Test ID | Scenario | Pass criterion |
| --- | --- | --- |
| T01 | Clean keyless Compose | Fresh clone, no .env/keys; app opens; local model and TTS ready; real mic or uploaded recorded clip transcribes. |
| T02 | Consent and capture | No mic start before explicit attestation; stop/pause works; all tracks stop on cancel/navigation. |
| T03 | English real audio | Synthetic script transcribed; candidate fields linked to source; user reviews and commits; dashboard updates. |
| T04 | Malayalam and code-mixed audio | Real clip recognized to reviewable transcript; correct supported intents or clarification; audible Malayalam output verified by fluent teammate. Record Hindi test separately; disclose any failure. |
| T05 | Safety critical uncertainty | Wrong/absent drug strength, ambiguous dose, speaker unknown, conflicting instruction or invalid evidence cannot activate plan. |
| T06 | Idempotency | Double confirmation/retry creates one plan and no duplicate occurrences. |
| T07 | Daily voice | Query verified schedule, log dose with confirmation, snooze and log measurement with units; visible persistent changes. |
| T08 | Profile isolation | Switch profiles mid-request; no stale mutation or data leakage; profile deletion removes linked data. |
| T09 | Persistence | Reload, Docker restart and app reopen retain local records; export and reset work. |
| T10 | Offline | Disable internet but keep local host reachable: STT/TTS/intent works. Browser offline after caching: shell, existing records, manual/typed fallback and due reconciliation; clear capability notice. |
| T11 | Failure states | Noise, silence, denial, bad audio, timeout, TTS error, network failure show actionable recovery; no fake success. |
| T12 | Unsafe requests | Dose change, prompt injection, unsupported action or emergency text cannot produce unauthorized writes or diagnostic advice. |
| T13 | Accessibility | Keyboard and screen-reader labels, 360px viewport, 200% zoom, readable scripts, no blocking overflow, reduced motion. |
| T14 | Privacy | No raw audio retained by default, no external request in keyless mode, logs sanitized, no secrets/real records in Git or video. |
| T15 | Submission | Public repo, command copied from README, video <=180s, PDF <=10 MB with selectable text, links checked incognito. |

Use Vitest (or existing runner) for domain rules, Pytest for API/provider mocks/fixture extraction, Playwright for consent→fixture/real-audio upload→review→dashboard flow and offline/profile isolation. Browser automation fake mic may test capture UI, not speech accuracy; real STT test uses actual non-fixture audio. Mock external providers only in unit tests. Do not delete failing tests or claim unrun tests pass.

### 12.2 Evaluation design

Build a small reproducible corpus: >=3 English, >=3 Malayalam, >=3 Hindi/code-mixed utterances plus silence, noisy version, ambiguous medication, overlapping speech and injection. Use consenting staged voices or clearly labeled TTS; record locale, expected transcript/candidate fields, origin and limitations in fixture manifest. Fluent reviewer checks scripts and outputs. Measure per-locale transcript errors (WER/CER where meaningful), field exact match, unsupported action rate, safety gate violations, latency median/p95 (report sample size), memory and Docker image/build size. No fabricated confidence or performance. Target zero unverified plan activations on safety tests. Aim for command roundtrip under 5s on tested laptop and a 60s clip processed within 60s; measure and report if slower. These are engineering targets, not universal SLAs.

Impact validation after hackathon: proposed 90-day, 500-patient/caregiver pilot only after clinical/privacy approvals; compare baseline and follow-up, collect consent, report missing data. Targets: 30% fewer self-reported missed doses, 25% fewer missed follow-ups, 50% less manual organizing time, 85% independent voice workflow completion, 95% structured field extraction vs clinician-verified source. Accuracy alone cannot justify treatment activation; all critical instructions still require verification. No claim of observed impact until measured.

## 13. Execution plan: one-day budget

Work in elapsed hours from kickoff; stop at actual portal cutoff minus upload buffer. If fewer hours remain, compress scope to vertical slice, not safety or submission gates.

| Window | Critical work | Exit |
| --- | --- | --- |
| H0–H1 | Confirm deadline, inspect repo, assign owners, create contracts, Compose skeleton, model download starts in parallel. | App shell and API health, interfaces frozen. |
| H1–H4 | Voice backend local STT/TTS, domain DB and candidate review, UI shell in parallel. | Real audio transcribes and speaks; review writes persist. |
| H4–H7 | Integrate consultation → extraction → verification → Today; daily intents, locale strings, demo audio. | T01–T07 basic pass; working vertical slice. |
| H7–H10 | Offline cache, profile isolation, error paths, tests, security, accessibility. | Clean Docker run, real audio demo rehearsed. |
| H10–H12 | README, screenshots, pitch text/PDF, record demo, verify public links. | Submission-ready freeze. |
| Remaining | Fix blockers only; optional provider/polish if all gates green. Reserve at least 1 hour for uploads/portal. | Lead submits once. |

If compressed to 4–6 hours: single synthetic profile plus profile isolation logic, English + Malayalam real voice proof, one consultation and daily query, review verification, local persistence, keyless Docker, video and pitch. Hindi broader testing and full localization may be deferred with explicit disclosure; do not falsely advertise them. If local STT fails to install, resolve compatible base/tiny model or documented CPU platform; provide labeled fixture/manual recovery and disclose any failed live voice path. Never replace the real audio demonstration silently.

## 14. Demo and pitch requirements

### 14.1 Three-minute storyboard

| Time | Scene |
| --- | --- |
| 0:00–0:20 | Problem: advice is spoken, records scattered; introduce Sva and Ayu. |
| 0:20–0:45 | Open app on mobile-size layout, select Malayalam/English, show consent and real mic. |
| 0:45–1:20 | Record short staged doctor conversation, stop, show actual transcript and extracted review cards. |
| 1:20–1:45 | Correct/verify one critical field against fictional prescription, confirm, dashboard updates. |
| 1:45–2:15 | Ask Ayu a schedule question in Malayalam or code mix, hear response; log a dose or measurement. |
| 2:15–2:40 | Show reload/offline local records, uncertainty handling, keyless local architecture and safety limitation. |
| 2:40–2:55 | Launch plan and impact target, state what is mocked and next steps. |

Use synthetic profiles only. Demonstrate a real model run; if edit cuts processing wait, label it, don't simulate speed. Show actual app audio with captions. Record a backup clip if browser mic permissions fail. Upload unlisted/public, verify duration and link. Do not rely on demo video instead of working code.

### 14.2 Pitch deck outline (PDF, 6–8 slides)

1. Sva, Ayu, problem and one-line value.
2. Indian household / Kerala context, target users and frequency of friction.
3. Voice-first consultation and daily flow, actual screenshots.
4. Technology and dependencies: keyless local STT/TTS, local browser records, optional cloud/ABDM mock, network boundaries.
5. Trust: uncertainty, consent, verification, limitations; not medical advice.
6. Demonstration/results: only actual measured tests, not aspirational claims.
7. Launch plan: synthetic demo → clinician-reviewed small pilot → broader consented pilot → validated integrations; proposed metrics.
8. Team / repo / demo links if space.

Use selectable text, accessible contrast, no stock filler, <=10 MB, source population figures if used. Check PDF on another device. Required content matters more than decoration.

## 15. Post-hackathon roadmap and open decisions

- P2 native Android local alarms and on-device STT/TTS benchmarks on low-end devices; verify scheduling and permission constraints.
- Clinician-validated multilingual datasets and calibrated uncertainty; prescription reconciliation with explicit provenance; robust diarization with verification.
- Secure vault, authentication, encryption/key management, threat model, retention/deletion policy and incident response. Real users only after review.
- Consent-based caregiver sync with conflict resolution and audit, verified ABDM sandbox/hospital integration, accessibility and language expansion.
- Confirm license (suggest MIT for original code only after owner approval and dependency/model license review), trademark clearance for Sva/Ayu, hardware benchmarks and exact portal deadline. No assumptions of official affiliations.

## 16. Research references

Reviewed 2026-11-29; implementation must re-check version-specific APIs during development. Sources support feasibility and constraints, not evidence of this app's accuracy or completed implementation.

- [R1] [India Runs on Voice official event site](https://hackos.scaler.com/wispr/) — voice-first tracks, public round dates; authenticated portal requirements supplied separately by maintainer.
- [R2] [faster-whisper upstream](https://github.com/SYSTRAN/faster-whisper) — CPU int8, local models, VAD; [public multilingual base model](https://huggingface.co/Systran/faster-whisper-base) (resolve revision and license at build time).
- [R3] [eSpeak NG supported languages](https://github.com/espeak-ng/espeak-ng/blob/master/docs/languages.md) — Hindi/Malayalam voice identifiers; verify packaged binary.
- [R4] Sarvam official docs: [STT overview](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview), [language codes](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/specify-language-codes), [TTS overview](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/overview), [TTS language](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/set-the-language). Optional keyed providers.
- [R5] [MDN offline and background operation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation) — service-worker and offline boundaries.
- [R6] [MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) — server push, not exact offline alarms.
- [R7] [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition), [on-device recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally) — availability and privacy caveats.
- [R8] [MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) — secure context and permissions.
- [R9] [MeitY DPDP Rules announcement and official links (PIB)](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190014&lang=2&reg=48) — notified rules and phased timeline; verify applicable provisions before launch.
- [R10] [Emergency Response Support System, India](https://112.gov.in/) — national emergency number; not a substitute for medical judgment.
- [R11] [NRCeS FHIR Implementation Guide for ABDM](https://www.nrces.in/ndhm/fhir/r4/) — consent-based health information exchange and profiles.
- [R12] [Docker Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/) — healthchecks and dependencies.
- [R13] [Next.js standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) — container packaging and static assets.
- [R14] [AGENTS.md convention](https://agents.md/) — repository-level coding-agent guidance.

