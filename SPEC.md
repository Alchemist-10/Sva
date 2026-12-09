# Sva 1.0: Product and Engineering Specification

> **Your health, in your words.**
> Ayu is the voice-first companion inside Sva.

| Field | Value |
| --- | --- |
| Version | 1.0.0-draft |
| Status | Accepted direction; features below are requirements, not claims of what is built. `CHANGELOG.md` records what is built. |
| Updated | 2026-12-10 |
| Supersedes | SPEC 1.0.0-hackathon (2026-11-29), kept in git history |
| Audience | Hackathon judges (likely end users), partners, invited testers, the four-person team and their coding agents |
| Region | India, Kerala first; Malayalam, Hindi, English |
| Delivery | Web PWA, Android APK, iPhone home-screen PWA; one Azure VM (ADR 0002, 0003, 0006) |
| Companion docs | `AGENTS.md` (how to work), `ROADMAP.md` (order), `DESIGN.md` (look and feel), `GLOSSARY.md` (words), `docs/adr/` (decisions), `docs/research/` (evidence), `docs/deploy/azure.md` (hosting and cost) |

Normative words: **MUST** and **MUST NOT** are release gates for the milestone that owns the feature. **SHOULD** is expected unless a ticket records why not. **MAY** is optional. Feature IDs (for example `F-SOS-1`) are stable; tickets reference them.

## 1. Product

### 1.1 One line

Sva turns what the doctor said into a care plan you can verify, then helps you and your family keep it, by voice, in your language, with your records on your own phone.

### 1.2 Why voice, why now

Care in Indian households is spoken: doctor's instructions, a parent's "I took it", a call to a son in another city. Older users, low-literacy users and Malayalam or Hindi speakers are badly served by form-heavy apps. The hackathon judges said it directly: meet people where they already are (WhatsApp-like voice notes), avoid web-only friction, earn trust through accountability. Sva's answer is a voice-first companion (Ayu), a family care circle, and channels people already use (Telegram, push, a printable card).

### 1.3 What Sva is not

Not a doctor, diagnostic tool, prescription generator, emergency monitoring service, pharmacy, hospital system or replacement for 112. Not a donor database scraped from government portals. Not a chatbot that answers anything.

### 1.4 Personas

| Persona | Context | Jobs |
| --- | --- | --- |
| Elder patient (Ammachi, 72, Kottayam) | Malayalam, diabetes and BP, low comfort with typing, smartphone shared with family | Know what to take today, say "I took it", get help fast, carry an emergency card |
| Caregiver child (Arjun, 34, Bengaluru) | Manages a parent remotely, English or Malayalam | See if Amma took her medicines, get SOS and missed-dose alerts, prepare questions before her visit |
| Chronic patient (Priya, 45, Thrissur) | Hindi or English, several medicines, frequent follow-ups | Record consultations, track readings, store prescriptions and bills once, find scheme paperwork |
| Donor (Rahul, 27, Kochi) | Willing blood donor | Get only requests he is eligible for, near him, and say yes or no in one tap |
| Admin (team) | Runs the service | Invite testers, see service health and message delivery, never see health records |

### 1.5 The showcase story (what judges should feel in 3 minutes)

1. Ammachi speaks Malayalam to Ayu: "What do I take this morning?" Ayu answers out loud, in Malayalam, and she says "kazhichu" (took it).
2. Arjun's phone shows the status pill: "Amma: 2 of 3 taken today". He gets a Telegram nudge when the evening dose is not reported.
3. A recorded consultation becomes a care plan she verifies field by field; a photo of the prescription adds evidence.
4. She taps SOS: her care circle is alerted, the emergency card is on screen, and Ayu reads out what to tell 112.
5. Rahul, a donor, receives a blood request he is eligible for, accepts, and the requester sees his contact.
6. All of it on a phone that installed Sva from a link, with records that never left the device unless she shared them.

## 2. Principles and invariants

These apply to every feature, ticket, test and demo. ADR 0014 lists what 1.0 loosened.

### 2.1 Medical safety (fixed)

- MUST NOT diagnose, prescribe, change dose or frequency, advise catch-up or double doses, interpret readings ("high", "normal", "improving"), or claim to monitor emergencies.
- Every extracted instruction (from speech, text, OCR or an LLM) is a **proposal** with evidence and explicit uncertainty. Unknown stays unknown: never infer speaker role, medicine name, strength, dose, unit, date, time or clinical authority.
- A medication becomes active only after field-by-field verification against a prescription or clinician confirmation. Editing a verified proposal resets verification. Changing an applied plan creates a new version. A blanket "yes" is never verification. Model confidence is never verification.
- Explicit urgent statements get the fixed emergency message (call 112) before anything else. Detection is a convenience, not a safety system, and the UI never implies otherwise.
- Reference guides (schemes, blood eligibility, scams, checklists) answer only from the curated, cited corpus with "last verified" dates; when the corpus has no answer Ayu says so.

### 2.2 Privacy and honesty

- Health records live on the device (ADR 0004). The server holds only what the user chose to share or what delivery needs.
- Consent before any recording (all participants), before any external provider, before any sharing, before joining the donor circle. Consent is recorded with purpose and notice version and can be withdrawn.
- The **processing place** (on-device, Sva server, external provider) of every speech, OCR or language request is visible.
- Raw audio and images are processed and discarded unless the user explicitly keeps them on the device. No health content in server logs. No third-party analytics, ads, fonts or CDNs.
- Never claim encryption, compliance, clinical validation, integration (ABDM, hospital, 112) or delivery guarantees that are not implemented and tested. Never call fixture, mock or demo data real.

### 2.3 Data scope

Synthetic data and invited testers only until the clinical and legal gate (section 12.3) passes. The UI says "Early access: do not rely on Sva for medical decisions" in Settings and onboarding, not on every screen.

### 2.4 Voice-first, never voice-only

Every task has a spoken path and an equivalent touch path. Large targets, captions for all speech, keyboard access, screen-reader labels, 200% zoom, reduced motion, Malayalam and Devanagari rendering. No background or continuous listening; the mic is open only in a visible listening state.

### 2.5 Engineering

- The domain layer alone commits record mutations, in transactions, validated against the active profile and session. AI output is typed proposals only, never database writes or tool calls.
- Profiles are isolated. Every async path uses the session guard (`apps/web/lib/session/session.ts`) so stale results after a profile switch are dropped.
- Every server mutation checks `can()` and writes an audit row in the same transaction.
- Prefer existing modules and dependencies. A new dependency needs a ticket that names it with a pinned version and licence.

## 3. Milestones

Milestones have no dates. Each one leaves Sva complete and usable on its own: nothing half-built is visible to users at a milestone boundary (unfinished features stay behind a build flag, not a broken screen). Tickets are ordered by blocked-by links, not by milestone: an unblocked ticket in a later milestone may be picked up early. Section 4 lists the features; `ROADMAP.md` lists the order.

| Milestone | Theme | After it ships, a user can... | Exit criteria |
| --- | --- | --- | --- |
| **M0 Foundation** | Same Sva, now a product | Install Sva from a real HTTPS domain on Android, iPhone or desktop; choose Malayalam, Hindi or English at onboarding; optionally create an account; everything the hackathon build did still works | No Hugging Face or "hosted demo" code or docs; static UI behind Caddy; `apps/server` with Postgres, auth and a seeded admin; deployed on Azure with cost guardrails; CI green; IndexedDB sync-ready conventions in place |
| **M1 Ayu, fluent** | The daily voice loop feels natural in three languages, and the app feels premium | Get a guided first run, talk to Ayu hands-free with automatic end of turn and interruption, hear natural Malayalam/Hindi/English voices, see what to ask, use the whole interface in their language, send a voice note or audio file for review, and see a filled Today and history | VAD and barge-in; Piper voices; suggestion chips and help; all strings in catalogs with ml/hi drafts; animated Ayu; voice-note inbox; readings and adherence views; guided onboarding, shared step pattern, state and help patterns (F-UX-1 to F-UX-5) applied to every existing screen |
| **M2 Care circle and safety** | Families connected, help one tap away | Invite caregivers, see a caregiver status pill, get missed-dose and SOS alerts by push and Telegram, carry a printable/shareable emergency card, trigger SOS, and use the Telegram bot for quick help | Care links with scopes; shared summary; Web Push; Telegram bot with linking, voice notes, SOS and digests; emergency card v2; SOS mode; admin console |
| **M3 Documents** | Enter it once | Photograph prescriptions, lab reports and bills; get OCR proposals they verify; keep a document wallet; get checklists for hospital admission, insurance claims and schemes; get refill nudges | Document wallet; tiered OCR; OCR-to-proposal path; checklists; refill tracking |
| **M4 Community and civic help** | Help beyond yourself | Join the blood donor circle and receive matched requests; check donor eligibility; request blood; check a suspected scam and prepare a 1930 report; read a cited scheme guide; find nearby verified places | Donor circle with background matching; eligibility self-check; request composer; scam check and 1930 card; scheme guide; Kerala places seed; cited-guide Q&A |
| **M5 Native and on-device** | Works when closed, thinks locally | Install the Android APK and get medication reminders at the right time even when the app is closed; use on-device language models where the phone or laptop can | Capacitor APK with exact-alarm reminders, native share/camera/notifications; signed release in CI; iPhone install guide and free-provisioning fallback; Gemma tier-1 behind eval |
| **M6 Launch** | Show it | Discover Sva on a striking landing page, watch the showcase walkthrough, trust the security and privacy posture | Landing page with generated and Blender assets; showcase seed data and script; security and privacy review; performance and accessibility pass; e2e suite; pitch refresh |

## 4. Feature catalog

Each feature lists its milestone, what it must do, and acceptance. Tickets break features into implementable units and carry file-level detail. "Existing" marks what the hackathon build already has (keep it working).

### 4.0 Foundation (M0)

**F-FND-1 Product cleanup.** Remove the Hugging Face Space (`space/`, `scripts/build-hf-space.sh`, `.github/workflows/deploy-hf.yml`, `keepalive-hf.yml`, `docs/deploy-hf.md`), `apps/web/lib/hosting.ts` and every `isHostedDemo`/`useHostedDemo` branch, "demo"/"hackathon"/"free demo" wording in UI and README. Keep historical benchmark results but mark them historical. Acceptance: `rg -i "hf.space|hugging ?face space|hosted demo|isHostedDemo"` finds nothing outside `docs/research`, `CHANGELOG.md` and `results/`.

**F-FND-2 Static UI build.** `apps/web` builds with `output: "export"` and `trailingSlash: true`. Delete `apps/web/app/api/*` and `lib/proxy.ts`; the UI calls `apiUrl(path)` from `lib/platform/api.ts`. Security headers (the current CSP and others in `next.config.ts`) move to the Caddyfile. Acceptance: `npm run build` produces `out/`; no route handlers remain; all existing tests pass.

**F-FND-3 Edge and compose.** Caddy serves `out/` with SPA fallback for `trailingSlash` routes, sets security headers, caps request bodies (audio 21 MiB, JSON 256 KiB), routes `/api/auth/*` and `/api/v1/*` to `server:4000` and other `/api/*` to `api:8000`. `compose.yaml` runs `caddy`, `server`, `api`, `db` (profile `local-db`) and a one-shot `migrate`. Keyless `docker compose up --build` still works locally with a dev admin. Acceptance: smoke script passes against `https://localhost` (Caddy internal CA) and the production domain.

**F-FND-4 Account server.** `apps/server` (Node 24, TypeScript strict, Hono, Better Auth, Drizzle) with `packages/db` schema and migrations (section 6.3). Email one-time-code sign-in (dev mailer logs codes locally; production uses an SMTP provider set by env), bearer-token sessions, JWKS endpoint, `can()` authorization, audit log, admin seeded from `SVA_ADMIN_EMAILS`. Health endpoint. Acceptance: integration tests against a real Postgres in CI; one admin exists after first boot in production.

**F-FND-5 Sign-in UI.** Optional "Sign in to connect your family" entry in Settings and onboarding; email code flow; signed-in state; sign out; delete account (server data erased, device records untouched). Acceptance: every on-device feature works signed out.

**F-FND-6 Sync-ready local data.** Apply the IndexedDB conventions in ADR 0004: UUIDv7 for new ids, `createdAt`/`updatedAt`/`rev`/`deviceId` via one `stamp()` helper, `meta.deviceId`, optional `v` per row, sync mode per store in the store registry. Reads accept the new optional fields before writes add them. Acceptance: migration tests with v7 databases; no row dropped.

**F-FND-7 PWA install.** `app/manifest.ts` (name, icons from the Ayu mark, theme from DESIGN tokens, `display: standalone`), install prompt on Android/desktop, iPhone "Add to Home Screen" guide, `navigator.storage.persist()` request with honest result. Service worker keeps caching the public shell only. Acceptance: Lighthouse installable; iPhone guide screenshots in `docs/validation.md`.

**F-FND-8 Language at onboarding.** Onboarding asks for interface language (English, മലയാളം, हिन्दी) and Ayu's voice language; stored on the profile; changeable in Settings. Built on the catalog system (F-I18N-1). Acceptance: switching language re-renders without reload.

**F-I18N-1 Message catalogs.** ADR 0012. `lib/i18n` with `t()`, `Intl` helpers, catalog type checks (every key exists in every locale; `reviewed` flag), a CI check that no JSX text literal remains in migrated folders. Acceptance: unit tests; lint rule or script.

**F-OPS-1 Azure deployment.** `docs/deploy/azure.md` runbook executed by the deployment owner: resource group, B2als_v2 VM, NSG, cloud-init (Docker, swap, ufw, fail2ban), DNS (subdomain A record), Caddy TLS, GHCR pull timer, secrets in `/etc/sva/.env`, nightly encrypted Postgres backup to Blob, auto-shutdown, budget, cost guard cron. Acceptance: production URL serves Sva over HTTPS; `docs/deploy/azure.md` "verification" section completed with real outputs.

**F-OPS-2 CI/CD.** GitHub Actions: lint, typecheck, unit tests (web, server, backend, contracts), static export build, server integration tests with a Postgres service, image builds pushed to GHCR on `main`, privacy gate (no secrets, no real data patterns). Acceptance: required checks on PRs.

### 4.1 Voice and Ayu (M1)

**F-VOX-1 Hands-free turn-taking.** Silero VAD (`@ricky0123/vad-web`, assets self-hosted under `public/vad/`) ends the user's turn after a configurable silence (default 900 ms), with a minimum speech duration and a max turn length (30 s commands). Push-to-talk remains. Voice states: idle, permission, listening, paused, processing, speaking, error (existing states extended, not replaced). Acceptance: unit tests on the state machine; manual check on Android Chrome and iPhone PWA recorded in `docs/validation.md`.

**F-VOX-2 Barge-in.** While Ayu speaks, a high-threshold VAD on the mic (echo cancellation on) stops playback and starts listening when the user speaks for more than 300 ms. A visible Stop is always available. If echo causes false barge-ins on a device, the setting "Let me interrupt Ayu" can be turned off. Acceptance: no self-triggering on laptop and Android speaker in a quiet room (manual test logged).

**F-VOX-3 Natural local voices.** Piper TTS in `api` for `en-IN`, `ml-IN`, `hi-IN` (ADR 0009), eSpeak NG fallback, licences checked and recorded. `/api/speak` returns audio per sentence chunk or the client splits text into sentences and plays them in sequence, first chunk under 1.5 s on the VM for a 20-word reply (measure and record). Acceptance: provider tests; RAM measured on the VM and recorded.

**F-VOX-4 Pre-rendered phrases.** Greeting, consent prompts, common errors and help prompts rendered at build time per locale (best licensed voice) to static files; captions identical to the catalog text. Acceptance: script reproducible; files under 2 MB total.

**F-VOX-5 Consented cloud voice.** Existing Sarvam opt-in upgraded to `saaras:v4` STT and `bulbul:v4-flash` TTS, plus Azure Speech F0 as an alternative provider. Consent per feature, processing place shown, never a silent fallback. Server-held keys (no user-entered keys in 1.0 production; the existing bring-your-own-key path stays for local development only). Acceptance: provider unit tests with mocks; one recorded real call per provider in `docs/validation.md`.

**F-VOX-6 What can I ask.** Suggestion chips under the Ayu panel built from the user's actual data ("What do I take this evening?" only when an evening dose exists), a "?" help sheet listing supported questions per locale with tap-to-ask, first-run coach marks (three steps, dismissible, never repeated after dismissal), and tooltips on the mic button states. Acceptance: chips never suggest unsupported intents (test against the intent rules file).

**F-VOX-7 Voice note and file input.** A single "Add by voice note or file" surface: record a voice note (up to 2 minutes), upload an audio file (ogg, opus, m4a, mp3, wav, webm; 20 MB), paste or type text. Each becomes an **inbox item** that is transcribed and then routed by the user to: consultation review, symptom note, question to Ayu, or discard. Same consent rules as consultation capture when the audio is a consultation. Telegram voice notes land in the same inbox once M2 ships (F-TG-3). Acceptance: e2e test with a fixture file; inbox items are profile-scoped and deletable.

**F-AYU-1 Animated 2D Ayu.** The axolotl avatar animates by state: idle breathing, listening (reacts to mic level), thinking, speaking (mouth driven by audio amplitude), happy (after a confirmed action), concerned (urgent flow), sleeping (offline). Reduced-motion users get static state images. Implementation per ADR 0011. Acceptance: under 40 KB added to the main bundle; 60 fps on a mid-range Android (manual check logged).

**F-I18N-2 Interface in three languages.** Every user-visible string in the app moved to catalogs, split per feature area (one ticket per area so they run in parallel), with machine-drafted `ml` and `hi` (`reviewed: false`) and a review checklist for fluent reviewers. Ayu's spoken templates follow. Acceptance: catalog completeness check passes; screenshots of Today in all three languages at 360 px.

**F-DASH-1 Today, filled.** Today shows, in order: SOS button (M2) placeholder area hidden until M2, next dose and today's doses, next follow-up, a "since yesterday" line (new readings, symptoms, inbox items), and Ayu. Empty states give one concrete next action each. Acceptance: snapshot tests for empty, partial and full profiles.

**F-DASH-2 Readings view.** Per metric (as entered, never merged across units): a list and a simple line chart of the user's own entries with dates, no reference ranges, no labels like "high". Acceptance: chart hidden when fewer than 3 entries; values and units exactly as entered.

**F-DASH-3 Adherence history.** A 14-day calendar strip per medication with Taken, Skipped, Not reported (never "missed", no percentages or streaks). Acceptance: matches dose reports; corrections show version boundaries.

### 4.2 Care circle, safety and channels (M2)

**F-CARE-1 Invite a caregiver.** A signed-in profile owner creates an invite (scopes preselected: view summary, view adherence, receive SOS, receive missed-dose alerts; each toggleable), shared as a link, QR code or 6-digit code, valid 72 hours, single use. The invitee signs in and accepts; the owner sees who joined. Revoke any time. Acceptance: server tests for scope checks, expiry, single use and revocation; audit rows.

**F-CARE-2 Shared summary.** When at least one caregiver link exists, the device publishes a minimal shared summary after each relevant change and at least daily when open: today's dose occurrences (medicine display name, slot, status), next follow-up date, last reading per metric only if the owner enabled "share readings", emergency card fields the owner marked shareable. Never transcripts, documents, symptoms (unless enabled) or history. The patient sees exactly what is shared ("What your family sees"). Acceptance: payload contract test; nothing outside the allowlist can be sent.

**F-CARE-3 Caregiver status pill.** On the caregiver's Today, one pill per linked person: name, "2 of 3 taken today", last update time, a dot for SOS or unreported doses; tapping opens the shared summary. Stale data (older than 24 h) says so. Acceptance: renders from summary fixtures; stale state tested.

**F-CARE-4 Reminders to relatives.** If a dose stays "not reported" 60 minutes after its reminder time (owner-configurable 30 to 180), the server sends caregivers with `receive_missed_dose` a nudge ("Amma's 8:00 PM dose is not reported yet"). The patient can mute this per medicine. Acceptance: outbox scheduler tests with a frozen clock; no message when reported in time.

**F-NOTIF-1 Notification outbox.** All server-originated messages go through `notification_outbox` with channel, recipient, template id, payload (minimal), dedupe key, attempts, status. A worker in `apps/server` delivers with retries and backoff and records results. Admin can see delivery status (not content). Acceptance: idempotent delivery tests; failure and retry tests.

**F-NOTIF-2 Web Push.** VAPID keys in server env; subscription stored per device and account; generic content ("Sva: you have an update") unless the user enables detailed notifications. iPhone requires the home-screen install; the UI says so. Acceptance: push received on Android Chrome and iPhone PWA (manual, logged).

**F-SOS-1 Emergency card v2.** Fields: name, age or birth year, blood group, allergies, conditions, current medicines (from the active care plan, read-only), emergency contacts, caregivers, preferred hospital, notes. Each field has a "show on card" toggle. Outputs: full-screen card (works offline, from the lock-screen-friendly home-screen icon shortcut), print (A6 and wallet size), share as image and PDF, and a QR code that encodes the card text (no server link needed). Card language selectable. Existing card component evolves; it is not replaced. Acceptance: renders with all field combinations; print CSS tested; QR decodes to the same text.

**F-SOS-2 SOS mode.** A visible SOS button on Today and in the Ayu panel. Press and hold 2 seconds (or say "SOS" / urgent phrase, then confirm) to: show the emergency card full screen with 112 and 108 call buttons, start the context script (F-SOS-3), and, if signed in with caregivers who have `receive_sos`, send an SOS alert through push and Telegram with the time and, only if the user allows it in that moment, an approximate location link. A cancel window of 5 seconds before alerts send. Never says help is coming. Acceptance: no alert without the hold or confirmation; cancel within window sends nothing; works offline for the card and calls (alerts queue and say "will send when online").

**F-SOS-3 Context script for emergency calls.** A read-aloud and on-screen script in the chosen language: who the patient is, age, location (as typed or allowed), conditions, current medicines, allergies, what happened (one line, optional voice). Ayu can speak it during a call on speaker. Acceptance: script generated from card fields only; snapshot tests per locale.

**F-TG-1 Telegram bot and linking.** One bot (`@SvaCareBot` or the name Akshay registers). Linking: Settings shows "Connect Telegram"; the server creates a single-use token; deep link `t.me/<bot>?start=<token>`; the bot binds `from.id` to the account. Unlink from either side. Production uses a webhook through Caddy with Telegram's secret token header; development uses long polling. Acceptance: link, unlink, token reuse rejected, wrong secret rejected.

**F-TG-2 Bot notifications.** Caregiver digests (daily at a chosen time: each linked person's shared summary), missed-dose nudges, SOS alerts, blood requests (M4). Inline buttons: "Open in Sva", "Called them", "Mute 1 day". Acceptance: templates in three languages; payload never exceeds the shared summary.

**F-TG-3 Voice-note quick help.** A linked user sends a voice note or text to the bot. The bot transcribes (Sva server STT, same limits) and answers from: the user's own shared summary ("Did Amma take her evening dose?" for caregivers; "What's my next dose?" for patients who share a summary), cited guides (M4), and SOS (an urgent phrase triggers the SOS confirmation buttons, never an automatic alert). Anything else: "Open Sva to do that" with a link. The voice note can also be forwarded to the app inbox (F-VOX-7) on the user's request. Acceptance: intent tests; no record mutation from Telegram except "add to inbox".

**F-WA-1 WhatsApp share and optional demo nudge.** Share sheet actions use `wa.me` links that the user sends themselves (emergency card text, blood request text, invite link). An optional server adapter for the WhatsApp Cloud API test number sends content-free nudges to at most 5 allowlisted testers, labelled "demo channel" in admin and docs, off by default. Acceptance: adapter disabled unless env configured; no health content in templates.

**F-ADM-1 Admin console.** `/admin` (role `admin` only): invite testers by email, list accounts (email, created, roles, linked channels; no health data), outbox delivery stats, service health (api, server, db, disk, memory from the host), recent audit events (metadata only), feature flags. Acceptance: authorization tests; non-admin gets 404.

### 4.3 Documents (M3)

**F-DOC-1 Document wallet.** Add documents by camera, photo library or file (image or PDF, 10 MB): type (prescription, lab report, bill/receipt, discharge summary, insurance card, ID card, other), date, facility, notes. Stored on the device (IndexedDB blobs, compressed images), never uploaded unless the user runs consented external OCR or shares. List, filter, view, delete, export. Acceptance: storage quota handling; delete removes blob.

**F-DOC-2 Tiered OCR.** Tier on-device: Tesseract.js (WASM) with `eng`, `mal`, `hin` data self-hosted, for printed text. Tier external with consent: Azure Document Intelligence F0 (read model) for handwriting and hard scans. Output: text with line boxes; processing place shown. A bake-off ticket measures both on a synthetic document set before the default is chosen. Acceptance: bake-off results in `docs/validation.md`; OCR text never auto-applied.

**F-DOC-3 OCR to proposals.** From a prescription's OCR text, the existing extraction (tier 0 rules, tier 1/2 per ADR 0008) creates medication proposals whose evidence points to the document line (image region highlighted). Review uses the existing receipt flow; verification method "prescription_checked" can cite the document. Acceptance: proposals carry document evidence; nothing activates without verification.

**F-DOC-4 Bills and receipts.** Bills record amount, date, facility, payer (self, insurance, scheme) as user-confirmed fields proposed from OCR. A simple per-year total by payer. Acceptance: totals computed only from confirmed fields.

**F-DOC-5 Checklists.** Cited, versioned checklists: hospital admission, insurance cashless and reimbursement claim, PM-JAY / Ayushman Vay Vandana / KASP paperwork. Each item can link a wallet document ("Aadhaar: in wallet"). Shows "last verified" date and source. Acceptance: checklist data validated by schema; sources present.

**F-REF-1 Refill nudges.** Optional "tablets on hand" per active medication; decremented by "taken" reports; a nudge when below 5 days at the current schedule. Never orders anything. Acceptance: calculation tests; nudge suppressed when quantity unknown.

### 4.4 Community and civic help (M4)

**F-BLD-1 Donor eligibility self-check.** Deterministic checklist from the National Standards for Blood Centres 2022 (age 18 to 65, weight thresholds, interval since last donation 90 days men / 120 days women, haemoglobin if known, listed deferrals), with citation, ending "The blood centre decides". Acceptance: rule tests per criterion with source references.

**F-BLD-2 Donor circle opt-in.** Signed-in users opt in with blood group, district, sex at birth (for interval rules), last donation date, channels and quiet hours. Separate consent; one-tap withdraw erases donor data. Recognition: donation log, badges, downloadable thank-you certificate. No money, gifts or discounts. Acceptance: consent recorded; withdraw erases rows; recognition never mentions rewards.

**F-BLD-3 Blood request and background matching.** A signed-in requester creates a request (patient blood group, component, units, hospital, district, needed by), sees the "never pay for blood" notice and links to Pol-Blood and eRaktKosh. The server matches compatible, eligible, opted-in donors in the district (component-aware compatibility table, cited) and notifies them in batches (first 10, then more every 15 minutes up to 50) by push and Telegram. A donor accepts or declines; on accept, requester and donor see each other's phone number. Requests expire (default 24 h). Rate limits per requester. Acceptance: matching tests (compatibility, cooldown, quiet hours, batches, expiry); contact never revealed before accept.

**F-BLD-4 Blood request composer.** For people outside the circle: compose a clear request message in the chosen language and share via WhatsApp/Telegram/SMS share sheet. Acceptance: message template snapshot tests.

**F-CIV-1 Scam check.** Voice or tap flow: "Someone called asking for OTP / payment for a health scheme / medicine delivery" leads through warning signs (curated, cited) and the immediate steps. Acceptance: content cited; no verdict like "this is a scam", only "these are warning signs".

**F-CIV-2 1930 report card.** Collects amount, time, transaction id, bank, account and caller details into a card that Ayu reads aloud for the 1930 call and that links to cybercrime.gov.in, with golden-hour guidance ("report immediately"). Stored on the device only. Acceptance: card fields; tel link; no data sent anywhere.

**F-CIV-3 Scheme guide.** Cited guide for PM-JAY, Ayushman Vay Vandana (70+), KASP and Karunya, ABHA creation, eSanjeevani: what it is, who may qualify (offline pre-check with "verify with the State Health Agency" where sources conflict), documents (links to F-DOC-5 checklists), where to apply. Acceptance: every claim has a source and last-verified date.

**F-CIV-4 Nearby verified places.** A small curated Kerala dataset (district hospitals, blood centres, Jan Aushadhi Kendras, 24x7 pharmacies where verified) with phone, address, map link and "last verified" date. Search by district; optional coarse location (not stored). Acceptance: dataset schema check; no entry without a verification date.

**F-CIV-5 Cited guide Q&A.** Ayu answers questions about the guides above only from the curated corpus (retrieval with the existing local multilingual E5 question matcher), showing the source; refuses otherwise. Acceptance: refusal tests for out-of-corpus questions; answer always shows source.

### 4.7 Premium experience on every surface (all milestones)

Sva is judged by older users and families in the first minute. Every surface must feel deliberate, calm and finished. These requirements apply to every UI ticket; the M1 experience tickets set the patterns.

**F-UX-1 Guided first run.** Onboarding is a short guided flow: welcome with Ayu speaking (pre-rendered voice) and captions, language choice, who this is for (me, my parent, someone else), profile name, microphone permission explained before the browser asks, a 20-second "try Ayu" moment with a suggested question, then Today. Every step can be done by voice or touch, skipped or revisited from Settings. No account required.

**F-UX-2 Guided tasks.** Multi-step tasks (consultation capture and review, caregiver invite, emergency card setup, SOS setup, donor opt-in, document capture, Telegram linking) use one shared step pattern: a visible step count, one decision per screen, Ayu can read each step aloud, Back never loses entered data, and the final step shows exactly what will be saved or sent.

**F-UX-3 States and recovery.** Every screen designs its empty state (one concrete next action), loading state (skeletons, never spinners longer than 400 ms without text), offline state (what still works), and error state (what happened in plain words, what to do, a retry). No raw error codes or stack text reach users.

**F-UX-4 Contextual help.** First-use coach marks (at most three per surface, never repeated after dismissal), tooltips on icon-only controls, a help sheet per area listing what Ayu can do there, and "What does this mean?" explanations on verification, processing place and sharing.

**F-UX-5 Polish bar.** Consistent spacing, type scale and motion from `DESIGN.md`; transitions tied to real state changes (150 to 250 ms, reduced-motion respected); haptics on key confirmations in the APK; sound cues (subtle, optional) for listening start and stop; no layout shift; tap targets 48 px; every screen reviewed at 360 px, 200% zoom and in Malayalam and Hindi before merge.

**F-UX-6 Consistent outside the app.** Notifications, Telegram messages, printed and shared cards, the install guide and the landing site use the same voice, names, iconography and tone as the app, in the user's language.

### 4.5 Native and on-device (M5)

**F-AND-1 Capacitor Android app.** `apps/mobile` (Capacitor 9, package `in.sva.app`) bundles `apps/web/out`. API origin from build config. Platform seam implementations for notifications, share, camera, haptics, app lifecycle. Acceptance: debug APK runs the full M2 flow against production.

**F-AND-2 Exact medication reminders.** Local notifications scheduled from the verified care plan (and snoozes), rescheduled on every plan change, boot and app open; `SCHEDULE_EXACT_ALARM` with a clear permission explanation and a fallback to inexact when denied (and the UI says so). Notification actions: Taken, Snooze 15 min. Acceptance: instrumentation or manual test log covering closed app, reboot and timezone change.

**F-AND-3 Signed release in CI.** GitHub Actions builds and signs a release APK (keystore in GitHub secrets, owned by the lead), attaches it to a GitHub Release with checksum. Free Android developer verification registration (limited distribution) noted. Acceptance: workflow run link; APK installs on a clean phone.

**F-IOS-1 iPhone install and fallback.** Home-screen install guide page in the app and docs; voice loop verified on the actual tester iPhone; a documented free-provisioning Capacitor iOS build procedure (`docs/ios.md`) for showing native reminders, with its 7-day limit stated. Acceptance: validation log from a real iPhone.

**F-ML-1 Indic on-device LLM eval.** A reproducible eval of Gemma 4 E2B (LiteRT-LM on Android; WebLLM/transformers.js on WebGPU laptops) against the extraction and intent fixtures in en/ml/hi, measuring schema validity, field exact match, evidence validity and latency. Decision recorded. Acceptance: script and results committed; ADR 0008 updated with the outcome.

**F-ML-2 On-device tier integration.** Only if F-ML-1 passes its bar: an opt-in "On-device understanding" setting that downloads the model with a size warning and routes extraction/intent proposals through it, falling back to tier 0. Acceptance: same contract tests as tier 0; processing place `device`.

### 4.6 Launch (M6)

**F-LND-1 Landing page.** A separate landing site (the existing `site/` Astro project, ADR 0011) at the root domain or `www`, app at `app.` subdomain (or `/app`, decided in the deploy ticket). Heavy but fast: Blender-rendered Ayu hero sequence, scroll-driven sections telling the showcase story, real app screenshots, download links (APK, install guide), privacy promise, team. LCP under 2.5 s on 4G mid-range Android. Acceptance: Lighthouse performance 85+, accessibility 95+.

**F-LND-2 Asset pipeline.** `assets/pipeline/` scripts that generate every landing and app asset reproducibly: Blender headless scenes, render to image sequences, encode to AVIF/WebM, icon and manifest images from the Ayu SVG master, pre-rendered voice phrases (F-VOX-4). Acceptance: one command regenerates outputs; CI job validates.

**F-SHOW-1 Showcase kit.** Seeded synthetic profiles (Ammachi, Arjun as caregiver, Priya, Rahul as donor) loadable from Settings in a "showcase" build flag; a scripted walkthrough (`docs/demo.md`) matching section 1.5; a backup recorded video. Acceptance: rehearsal log.

**F-SEC-1 Security and privacy review.** Threat model, dependency audit, authz test sweep, rate limits, secrets scan, backup restore test, DPDP posture document (purposes, consents, retention, erasure, processors, breach steps). Acceptance: findings fixed or ticketed.

**F-QA-1 End-to-end suite.** Playwright suite covering onboarding, consultation to verified plan, daily voice with fixture audio, caregiver link and status pill, SOS with mocked channels, OCR proposal path, donor request matching (server test harness). Acceptance: runs in CI on every PR to `main`.

## 5. Architecture

### 5.1 Topology

```mermaid
flowchart LR
  subgraph Device[Phone or laptop]
    UI[Sva UI: static export, PWA or Capacitor] --> IDB[(IndexedDB: health records, documents)]
    UI --> ODM[On-device: VAD, Tesseract.js, optional Gemma]
  end
  UI -->|HTTPS| C[Caddy: static files, TLS, headers, routing]
  TG[Telegram] -->|webhook| C
  C -->|/api/auth, /api/v1| S[apps/server: Hono, Better Auth, Drizzle, outbox worker, Telegram bot]
  C -->|other /api| A[api: FastAPI speech, extraction, intent; stateless]
  S --> PG[(PostgreSQL 18: accounts, links, consents, summaries, outbox, donors, audit)]
  S -->|push, Telegram, WhatsApp demo| N[Notification channels]
  A -. consent only .-> X[External providers: Sarvam, Azure Speech, Azure Document Intelligence]
  S -->|transcribe voice notes| A
```

### 5.2 Repository layout (target)

```text
apps/web/            Next.js static UI (export). lib/platform, lib/i18n, lib/db, lib/voice, lib/domain areas
apps/server/         Node 24 Hono service: auth, API v1, outbox worker, Telegram bot, schedulers
apps/mobile/         Capacitor Android (and iOS fallback) project
packages/db/         Drizzle schema, migrations, seed (imported by apps/server only)
contracts/           Shared wire contracts: Python (Pydantic) and TS (Zod) plus fixtures
backend/             FastAPI speech/extraction service (unchanged role)
site/                Astro landing site
assets/pipeline/     Reproducible asset generation (Blender, encoders, icons, voice phrases)
deploy/              Caddyfile, compose overrides, cloud-init, systemd units, backup and guard scripts
docs/                adr/, research/, deploy/, learnings.md, decisions.md, validation.md, demo.md
```

### 5.3 Service responsibilities

| Unit | Owns | Must not |
| --- | --- | --- |
| UI (`apps/web`) | Voice controller, consent UX, records, review, documents, rendering, platform seam | Call providers directly, hold server secrets, import `packages/db` |
| Local domain (`apps/web/lib/db`, `lib/plan`, `lib/session`) | Profiles, transactions, verification, idempotency, reminders, exports, shared-summary building | Network writes except through the sharing client; clinical inference |
| Caddy (`deploy/Caddyfile`) | TLS, static files, security headers, body limits, routing, Telegram webhook path | Business logic |
| Account server (`apps/server`) | Auth, `can()`, care links, invites, shared summaries, outbox, Telegram bot, donor matching, admin API, audit | Health records beyond the consented shared summary; calling LLMs |
| Speech/extraction API (`backend`) | STT, TTS, extraction, intent, question matching; provider capability; ephemeral media | Persistence, accounts, records |
| Contracts (`contracts`) | Wire formats shared by UI, server and API | Behavior |
| Mobile shell (`apps/mobile`) | Native plugins and build config | UI code (it bundles `apps/web/out`) |

### 5.4 API surface

Speech/extraction (existing, unchanged paths, served by `api`): `GET /api/health`, `GET /api/capabilities`, `POST /api/transcribe`, `POST /api/extract`, `POST /api/intent`, `POST /api/speak`, `POST /api/question-matches`. New: `POST /api/ocr/extract` (consented external OCR proxy, M3), `POST /api/guides/answer` (cited Q&A, M4).

Account server (new, `apps/server`, bearer auth unless marked public):

| Area | Endpoints |
| --- | --- |
| Auth (Better Auth) | `/api/auth/*` (email OTP, session, JWKS, Telegram login later) |
| Me | `GET /api/v1/me`, `DELETE /api/v1/me` |
| Subjects | `PUT /api/v1/subjects/:id` (register a local profile id for sharing), `DELETE /api/v1/subjects/:id` |
| Care circle | `POST /api/v1/subjects/:id/invites`, `POST /api/v1/invites/:code/accept`, `GET /api/v1/subjects/:id/links`, `PATCH /api/v1/links/:id` (scopes), `POST /api/v1/links/:id/revoke` |
| Shared summary | `PUT /api/v1/subjects/:id/summary`, `GET /api/v1/subjects/:id/summary` (caregiver) , `GET /api/v1/circle` (all summaries I can see) |
| Emergency | `PUT /api/v1/subjects/:id/emergency-card` (shareable fields only), `POST /api/v1/subjects/:id/sos`, `POST /api/v1/sos/:id/cancel` |
| Notifications | `POST /api/v1/push/subscriptions`, `DELETE /api/v1/push/subscriptions/:id`, `POST /api/v1/telegram/link-token`, `DELETE /api/v1/telegram/link`, `POST /api/telegram/webhook` (public, secret header) |
| Reminders | `PUT /api/v1/subjects/:id/dose-schedule` (minimal: slot times and medicine display names for missed-dose nudges), `POST /api/v1/subjects/:id/dose-events` |
| Donors | `PUT /api/v1/donor`, `DELETE /api/v1/donor`, `POST /api/v1/blood-requests`, `GET /api/v1/blood-requests/:id`, `POST /api/v1/blood-requests/:id/respond`, `POST /api/v1/blood-requests/:id/close` |
| Admin | `GET /api/v1/admin/accounts`, `POST /api/v1/admin/invites`, `GET /api/v1/admin/outbox-stats`, `GET /api/v1/admin/health`, `GET /api/v1/admin/audit`, `PATCH /api/v1/admin/flags` |
| Health | `GET /api/v1/health` (public, no data) |

Every endpoint validates input with Zod schemas from `contracts/ts`, returns the shared error envelope `{"error":{"code","message","retryable"},"requestId"}`, sets `Cache-Control: no-store`, and checks `can()`.

### 5.5 Error codes

Existing speech codes stay. Server adds: `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INVITE_EXPIRED`, `INVITE_USED`, `LINK_REVOKED`, `CONSENT_REQUIRED`, `CHANNEL_NOT_LINKED`, `REQUEST_EXPIRED`.

## 6. Data

### 6.1 On the device (IndexedDB, canonical)

Existing stores (`profiles`, `meta`, `consultations`, `transcriptRevisions`, `consents`, `candidates`, `medicationPlans`, `followUps`, `measurementTasks`, `doseReports`, `reminderPrefs`, `snoozes`, `observations`, `symptoms`) keep their rules (see `apps/web/lib/db/AGENTS.md`). New stores: `inbox` (M1), `documents` and `documentBlobs` (M3), `emergencyCard` (if not already in `meta`/`profiles`, M2), `sharing` (what is shared per profile, last publish, M2), `bills`, `refills` (M3), `civicCards` (scam and 1930 cards, M4). Conventions (ADR 0004): UUIDv7, `createdAt`, `updatedAt`, `rev`, `deviceId`, optional `v`, reserved `deletedAt`, one `stamp()` helper, store registry with sync mode, hard delete for erasure.

Dates: instants ISO 8601 UTC; date-only `YYYY-MM-DD`; IANA timezone per profile (default `Asia/Kolkata`); never coerce date-only to midnight UTC. Units are strings exactly as entered. Medicine names are never translated.

### 6.2 Domain rules kept from 1.0-hackathon

Candidate states `draft -> needs_review -> verified -> applied` or `rejected`; evidence by segment, revision and code-point offsets with quote check; supersession instead of mutation; deterministic occurrence ids; supported frequencies (daily, twice daily with explicit slots, weekly with weekday, date-only follow-up), unsupported schedules stay pending; meal-relative timing with user-chosen reminder times; self-reported labels. These are tested today; do not weaken them.

### 6.3 On the server (PostgreSQL 18, Drizzle in `packages/db`)

Initial tables (full DDL in `docs/research/data-auth.md` section 5; the M0 schema ticket finalizes it):

| Table | Purpose |
| --- | --- |
| Better Auth tables (`user`, `session`, `account`, `verification`, `jwks`) | Identity; `user.role` is `user` or `admin` |
| `subjects` | id = device profile id, `owner_user_id`, display name, created |
| `care_links` | subject, caregiver user, scopes (checked catalogue), status, granted/revoked timestamps |
| `invites` | subject, code hash, scopes, expires, used_by, used_at |
| `consent_events` | user, subject, purpose, notice version, granted/withdrawn, append-only |
| `emergency_cards` | subject, shareable fields JSON (validated), updated |
| `shared_summaries` | subject, payload JSON (validated by contract), published_at |
| `dose_schedules`, `dose_events` | minimal schedule and reported events for missed-dose nudges |
| `sos_events` | subject, created, cancelled, location (optional, coarse), status |
| `push_subscriptions`, `telegram_links`, `telegram_link_tokens` | channels |
| `notification_outbox` | channel, recipient, template, payload, dedupe key, attempts, status, timestamps |
| `donor_profiles`, `donation_logs`, `blood_requests`, `blood_request_matches` | donor circle |
| `audit_log` | actor, action, entity, subject, request id, timestamp; no content |
| `feature_flags` | admin flags |

Rules: UUIDv7 keys; `timestamptz`; expand-then-contract migrations; every subject-scoped table has an erasure path triggered by account or subject deletion; audit retained at least 1 year; RLS on `shared_summaries`, `emergency_cards`, `care_links` as a backstop to `can()`.

## 7. Voice engineering

Pipeline: user gesture opens the mic -> VAD segments speech (F-VOX-1) -> utterance encoded (Opus/WebM or browser default) -> `/api/transcribe` with locale hint, consent flags and session id -> transcript shown -> intent or extraction -> answer template in the profile language -> TTS per sentence -> playback with barge-in armed (F-VOX-2). Limits: 30 s command, 120 s consultation clip (multiple clips per consultation allowed), 2 minutes voice note, 20 MiB upload. Locale routing: `ml-IN` and `hi-IN` to IndicConformer, `en-IN` and auto to Whisper base; consented cloud uses Sarvam `saaras:v4` with code-mix mode. The failure matrix from 1.0-hackathon (noise, silence, denied permission, overlapping speakers, code-mix, ambiguous numerals, network loss, provider timeout, interruption, TTS failure, malicious transcript, profile switch) still applies and every new surface (Telegram, inbox, OCR) inherits it.

## 8. Security, privacy and compliance

- Threats in scope: account takeover, caregiver over-reach (scope bypass), invite and link-token replay, IDOR on subject endpoints, notification spoofing (Telegram webhook secret), donor contact scraping, abuse of blood requests, prompt injection through transcripts/OCR/Telegram text, XSS through user text, secret leakage in images and logs, cost exhaustion (rate limits, provider quotas).
- Controls: `can()` on every endpoint plus RLS backstop; hashed invite codes and single-use tokens; rate limits per account and IP at Caddy and in the server; Telegram secret header; contact reveal only after donor accept; text rendering without `dangerouslySetInnerHTML`; CSP at Caddy; secrets only in `/etc/sva/.env` on the VM and GitHub secrets; no health content in logs; nightly encrypted backups with a restore test.
- DPDP posture (not a compliance claim): purpose-specific consent events with notice versions, minimal server data, erasure on account or subject deletion, processor list (Azure, Telegram, Sarvam, email provider), breach steps documented in `docs/privacy.md` (F-SEC-1). Main DPDP obligations commence around May 2027 per secondary sources; verify against the Gazette before any real-patient use.
- External providers: off by default, enabled per feature with consent, keys server-side, data minimised, retention terms recorded in `docs/privacy.md`.

## 9. Deployment and cost

One Azure VM (ADR 0006). Production layout, CLI runbook, cost table and guardrails: `docs/deploy/azure.md`. Expected spend: about USD 27 per month 24x7 (USD 18 with nightly shutdown) against USD 100 credit; free tiers only for AI services; hard stop by the student spending limit; VM guard deallocates above USD 70 month-to-date.

## 10. Quality gates

| Gate | Applies from | Check |
| --- | --- | --- |
| G1 Build | M0 | `apps/web`: lint, typecheck, test, export build. `apps/server`: lint, typecheck, unit and Postgres integration tests. `backend`: pytest. `contracts`: both test suites and drift check. |
| G2 Safety | M0 | Existing safety tests (unverified/edited/ambiguous/wrong-profile proposals cannot activate; idempotency; urgent phrases; no writes from Ayu answers) pass unchanged. New sources (OCR, Telegram, LLM tier) add the same tests. |
| G3 Authorization | M0 | Every server endpoint has allowed and denied tests per role and scope. |
| G4 Privacy | M0 | Privacy gate script: no secrets, no real-data patterns, no health content in logs (log capture tests), no external requests without consent flags. |
| G5 Accessibility | M1 | 360 px, 200% zoom, keyboard, screen-reader labels, reduced motion, Malayalam and Devanagari rendering on every new screen (manual checklist in PR). |
| G6 Performance | M1 | Main bundle budget (gzip) recorded per PR; VM memory under 3.2 GiB at idle with all services; first spoken chunk under 1.5 s for a 20-word reply (measured). |
| G7 E2E | M2 | Playwright suite (F-QA-1) green. |
| G8 Showcase | M6 | Full walkthrough rehearsed on the real Android phone, the real iPhone and a laptop, against production. |

Tests never get deleted to pass; unrun tests are listed as unrun in the PR.

## 11. Showcase checklist

- Production URL over HTTPS, APK link and iPhone install guide work from a clean device.
- Seeded showcase profiles loaded; no real personal data visible anywhere, including notifications.
- Telegram bot linked on the presenter's and a teammate's phone; push enabled on both.
- Voice loop rehearsed in Malayalam, Hindi and English on venue-like network; offline card and SOS rehearsed in airplane mode.
- VM started and warmed (models loaded) one hour before; `docs/deploy/azure.md` pre-showcase checklist done; budget checked.
- Backup video recorded; fallbacks known (fixture audio, typed input).

## 12. Open questions and gates

### 12.1 Open questions (each is a ticket in the backlog)

- OCR default tier after the bake-off (F-DOC-2).
- Whether Gemma 4 E2B meets the Indic bar (F-ML-1).
- Piper voice quality and licence per locale (F-VOX-3).
- Whether `az consumption budget` works on the student subscription and whether the region allows B2als_v2 and the free Flexible Server (F-OPS-1, runbook step 0).
- App at a subdomain or a path; landing at the apex (F-LND-1, F-OPS-1).
- Email provider for sign-in codes in production (free tier) (F-FND-4).

### 12.2 Deferred beyond 1.0

ABDM/ABHA integration (mock only), general health Q&A, drug-interaction warnings, SMS with DLT, WhatsApp Business production, full encrypted sync, 3D Ayu in the app, iOS App Store, Jan Aushadhi price comparison, live blood stock, medicine QR decoding, insurance integrations.

### 12.3 Clinical and legal gate (before any real patient data)

Independent clinician review of every safety flow, threat model and penetration test, DPDP legal review against the Gazette text, accessibility testing with older users, consent and grievance process, data processing agreements with every processor, regulatory classification assessment. Not part of 1.0.

## 13. References

Research for this version lives in `docs/research/` (each file cites primary sources with access dates): `market-landscape.md`, `platform-targets.md`, `ios-distribution.md`, `messaging-channels.md`, `on-device-llm.md`, `voice-pipeline.md`, `data-auth.md`, `azure-deploy-cost.md`, `civic-health-features.md`, `visual-assets-pipeline.md`. Hackathon-era references (R1 to R14) are in the git history of this file.
