# Decisions

Concise records of choices not fully fixed by `SPEC.md`. Newest last.

## 2026-11-30: Shared contracts v1.0 live in `contracts/` (#2)

- **Context:** web, speech and domain work must start in parallel against one wire format (SPEC §7) without the API and web packages sharing a lockfile owner.
- **Choice:** standalone `contracts/python` (Pydantic 2.14, strict) and `contracts/ts` (Zod 4.6), each with its own pinned manifest, both validated against one fixture set in `contracts/fixtures`. JSON Schema is generated from Pydantic and drift-checked by a test.
- **Notable rules:** all keys required and unknown keys rejected; clinical absence is explicit (`missing` / `ambiguous`, value `null`); evidence offsets and length limits count Unicode code points; dates and times use ASCII digits; speech providers cannot attribute speakers; a `verified` candidate must be clinician-attributed with every critical field individually attested. Medication strength may be `missing` when verified (not stated on the prescription) but never `ambiguous`.
- **Trade-off:** the validators duplicate a small amount of rule logic in two languages; the shared fixtures are the guard against divergence. The domain layer still owns state transitions, idempotency and commits.
- **Tooling:** `contracts/ts/.npmrc` sets `legacy-peer-deps=true` because npm 10 and 11 crash (`reading 'edgesOut'`) resolving vitest 4's optional browser peer set. No optional peer is used.
- **Consequence:** Docker build contexts must include `contracts/`; Next must transpile `@sva/contracts`.

## 2026-12-10: Sva 1.0 direction (lead, planning session)

Index of the decisions made when moving from hackathon demo to showcase product. Each ADR holds the detail; this log only points to them.

- Product posture: showcase product, invited testers, synthetic or non-clinical data, safety rules unchanged: [ADR 0001](adr/0001-showcase-product-posture.md).
- Platforms: one static UI build as PWA and Capacitor Android APK: [ADR 0002](adr/0002-platform-targets.md).
- iPhone: home-screen PWA, free Xcode provisioning as fallback: [ADR 0003](adr/0003-ios-distribution.md).
- Data: records on device; PostgreSQL 18 with Drizzle for accounts and sharing only; sync-ready IndexedDB conventions now: [ADR 0004](adr/0004-data-ownership-and-database.md).
- Auth: Better Auth email codes, bearer tokens, admin seed, caregiver access as scoped links: [ADR 0005](adr/0005-auth-and-rbac.md).
- Hosting: one Azure B2als_v2 VM with Compose and Caddy, five cost guardrails: [ADR 0006](adr/0006-hosting-single-azure-vm.md).
- Topology: Caddy plus Node account server plus stateless FastAPI; no Next server at runtime: [ADR 0007](adr/0007-service-topology.md).
- ML: tiers (rules, on-device Gemma after eval, consented cloud); no LLM on the VM: [ADR 0008](adr/0008-ml-tiering-on-device-first.md).
- Voice: half-duplex with VAD and barge-in, Piper local voices, consented Sarvam/Azure voices: [ADR 0009](adr/0009-voice-pipeline.md).
- Channels: in-app, push, Telegram; no personal-number WhatsApp automation: [ADR 0010](adr/0010-messaging-channels.md).
- Ayu animation and asset pipeline: [ADR 0011](adr/0011-animated-ayu-and-asset-pipeline.md).
- Localization: typed per-feature catalogs: [ADR 0012](adr/0012-localization.md).
- Blood donation: opt-in donor circle with background matching, recognition only: [ADR 0013](adr/0013-blood-donation-scope.md).
- Safety horizons: what 1.0 loosens: [ADR 0014](adr/0014-safety-rule-horizons.md).
- Workflow: self-contained tickets for stateless agents: [ADR 0015](adr/0015-agent-first-ticket-workflow.md).
- Deploy owner is Akshay (his Azure for Students subscription). Agents take deploy, DNS, spending, secret, release, merge and repository-setting actions only with explicit approval for that action.

## 2026-12-10: Server schema (M0-05)

- Tables follow `SPEC.md` 6.3 names. From the research draft, `emergency_contacts` is replaced by `emergency_cards.fields`, `device_tokens` by push endpoints in `push_subscriptions`, `telegram_identities` by `telegram_links`, and `care_invites` by `invites`. `inbox_relay` is added for Telegram text handed to the app inbox. No ciphertext columns yet.
- `audit_log` gains `request_id` (SPEC 6.3 lists it) and has no foreign keys so rows outlive the accounts they mention.
- The erasure registry records columns and an action per table (`delete`, `anonymise`, `mark_erased`, `retain`) rather than bare table names, so the executor knows which column to match and that `audit_log` and `consent_events` are kept. The `user` row is anonymised, not deleted, because retained consent events reference it.
- The Better Auth CLI is the `auth` npm package (`npx -y auth@1.7.30 generate`); `@better-auth/cli` is deprecated. It is run with `npx`, not added as a dependency.

## 2026-12-10: Server scaffold (M0-06)

- HTTP status per error code: speech codes keep the API's meaning (`INVALID_INPUT` 400, `CONSENT_REQUIRED` 403, `AUDIO_TOO_LONG` 413, `UNSUPPORTED_MEDIA` 415, `NO_SPEECH`/`UNSUPPORTED_LOCALE`/`EXTRACTION_UNCERTAIN` 422, `BUSY`/`MODEL_UNAVAILABLE`/`PROVIDER_UNAVAILABLE` 503, `PROVIDER_TIMEOUT` 504, `INTERNAL_ERROR` 500); server codes are `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT`/`INVITE_USED`/`CHANNEL_NOT_LINKED` 409, `INVITE_EXPIRED`/`LINK_REVOKED`/`REQUEST_EXPIRED` 410, `RATE_LIMITED` 429. Table in `apps/server/src/errors.ts`.
- Server-only error codes live in `apps/server/src/errors.ts` until #109 (M0-08) adds them to `contracts/ts`; then the server should import them.
- The rate limiter keys by the first `X-Forwarded-For` address (Caddy is the only client in production) and falls back to the socket address.
- `@types/pg` is a server dev dependency because typechecking compiles the copied `@sva/db` sources.

## 2026-12-10: v1 account-server contracts (M0-08)

- Server contracts are TypeScript only (`contracts/ts/src/server`). Only `apps/server` and `apps/web` speak them; FastAPI stays account-free (ADR 0007), so a Python mirror would be dead code.
- `AnyUuid` accepts version 4 and 7 only (not every RFC 9562 version): v4 for device profiles made before sync-ready ids, v7 for everything the server mints. Widen by an additive change if another version ever appears.
- Shapes the ticket left open, chosen to keep the server minimal: `PutSummaryRequest` carries only the summary (consent is recorded when the care link is made); dose schedules use weekday names like the rest of the contracts (the server maps them to `smallint[]`); `SharedReading` holds metric, value and unit as entered with no range or flag; `AdminAuditItem` omits `meta`; `BloodRequestSummary.contact` is allowed only for the requester or a donor who accepted; blood request units are 1 to 6 in the contract (the table allows up to 10).
- `apps/server/src/errors.ts` still defines its own code list from M0-06. Switching it to `ServerErrorCode` is a small follow-up in that package.

## 2026-12-10: Auth, authorization and erasure (M0-07)

- `nodemailer` is pinned at 10.6.6 (latest stable, MIT-0), not 6.x or 7.x as the ticket suggested; the transport API used here is unchanged.
- A claimed patient (`subjects.claimed_by_user_id`) holds every care scope but no owner action (`manage_circle`, `subject.*`, `sos.*`). Admins are denied every subject action, even on a subject they own; an admin who also cares for family should use a separate account.
- Admin promotion also runs when a listed email completes sign-in, so `SVA_ADMIN_EMAILS` takes effect without rerunning `npm run seed:admin`.
- Account erasure keeps the `user` row as an anonymised tombstone (`erased+<id>@invalid`, name `Erased account`, `deleted_at` set) and owned subjects as tombstones (`erased_at`, display name `Erased`), because retained consent events reference both. A subject the user had only claimed is unlinked, not erased.
- Following the registry, an emergency card or shared summary last written by the erased user is deleted even on someone else's subject; the owner's device republishes it.
- OTP codes are stored hashed, expire after 10 minutes and allow 3 attempts. Sends are limited to 5 and verifies to 10 per 15 minutes per hashed client IP. Better Auth log messages are dropped (they can include emails); only their level is logged.
- The OTP email goes out in `en-IN` because the account's language is unknown before sign-in. The Malayalam and Hindi templates in `smtpMailer.ts` need native review.

## 2026-12-10: Care circle invites and links (#146)

- **Code format:** every invite has a 6-digit short code (SPEC) and a 32-byte base64url link token (the frozen `CreateInviteResponse` requires both). `POST /invites/:code/accept` takes either. Both are stored only as `HMAC-SHA256(secret, code)` with the existing `BETTER_AUTH_SECRET`; no new env var.
- **Guessing:** accept is limited to 10 attempts per signed-in user per 15 minutes. A 6-digit code is still guessable by a determined signed-in attacker; the 72 hour single-use window makes that acceptable for early access. `invites.failed_attempts` is not used yet.
- **Consent link:** `invites` has no `consent_event_id`, so accept uses the owner's latest `care_link` `granted` consent for that subject recorded at or before the invite (created in the same transaction). A schema column would be cleaner; propose it if a later ticket touches `packages/db`.
- **Denied accepts** are audited as `invite.accept_denied` in their own transaction with `meta.reason` only, so the row survives the rolled-back attempt.
- **Read vs write denial:** `GET /subjects/:id/links` answers `NOT_FOUND` for strangers, admins and unknown ids (no id oracle); a caregiver gets only their own row. Mutations answer `FORBIDDEN` through `assertCan`. Malformed ids are `NOT_FOUND`.
- **Erasing a subject** deletes rows in every `delete` entry of `ERASURE_SUBJECT_TABLES`; `audit_log` and `consent_events` are retained proof and the subject stays as a tombstone (`Erased`). The test asserts zero rows in every other `subject_id` table found in `information_schema`. An erased id cannot be registered again. `DELETE /subjects/:id` returns 204 (no contract body).
- **Idempotent accept:** the same user repeating an accepted invite gets their active link back; if they have since left, it is `INVITE_USED`. Admins cannot accept invites or register subjects.

## 2026-12-10: Notification outbox and worker (M2-06)

- Recipient resolution (push subscription, Telegram chat id) is each channel sender's job. A recipient with no address returns `{ ok: false, retryable: false, reason: "not_linked" }`, so the row goes `dead` at once instead of retrying.
- A retryable failure puts the row back to `pending` (not `failed`) with `attempts + 1` and `next_attempt_at` 30 s, 1, 2, 4, 8 min (cap 30 min); the 6th failed attempt is `dead`. `last_error` keeps only a short `[a-z0-9_]` code; anything else is stored as `sender_error`.
- `scheduleEvery` has no table of its own: it takes `pg_try_advisory_xact_lock` per job and records each interval bucket as a `notify.job_run` row in `audit_log`, which is what makes "once per interval across instances" durable. A job that throws leaves its bucket open for the next tick.
- Locale order is the row's `locale` column, then `user.locale`, then English; `ml-IN` and `ml` both map to the `ml` table. Malayalam and Hindi templates are drafts (`reviewed: false`) and need native review.
- `startNotifyRuntime` needs three lines in `src/index.ts` (import, start, stop on shutdown), not one.

## 2026-12-10: Shared summaries and circle overview (M2-04)

- **Scope filtering:** `view_summary` sees follow-up, readings and the emergency card; `view_adherence` sees doses. A stripped field is `null`, and stripped `doses` is `[]` because the contract requires an array. Owner and claimed patient see everything.
- **Responses:** `PUT /subjects/:id/summary` returns 204 (no response contract); `GET` returns a `CirclePerson`. Invalid bodies are 400 `INVALID_INPUT` (the existing server convention), not 422. Publishing is owner only (`summary.publish` in `OWNER_ACTIONS`), so caregivers, strangers and admins get 403.
- **Read refusals** (stranger, admin, revoked or scope-less link, unknown id) are `NOT_FOUND`, audited as `summary.view_denied` in their own transaction. `GET /circle` lists only active links with a read scope; owners' own subjects and admins get `[]`. Every circle read writes `circle.view` with a count.
- **Consent:** each publish reuses the owner's latest `share_summary` consent for that subject if it is `granted`, else appends a new one (notice `share_summary.v1`). Summaries expire 7 days after publish; expired or revoked rows are not served. `stale` is publish time older than 24 h.
- **`sosActive`** is shown only to readers with `receive_sos` (pending, or sent within 1 h).
- **RLS:** the migration creates `sva_app` as `NOLOGIN`; giving it a password and pointing `DATABASE_URL` at it is a deploy step for the deploy owner. Until then the server still connects as the owner role, so RLS is defined and tested but not yet enforcing in production. Services in this ticket set `app.user_id`; the care circle services and `can()` do not yet, so switching roles first needs them to.
- `packages/db/tests/schema.test.ts` counted applied migrations as a literal `1`; it now compares against the journal length so new migrations do not break it (same idempotency check).

## 2026-12-10: Consultation demo strings and the VisitQuestions fetch (#103, #104)

- **Context:** #103 replaces the demo copy in onboarding, settings and about. Its AC1 grep does not match the consultation strings, and #104 moved every browser API call behind `apiUrl()`.
- **Choice:** #103 leaves "Type or use a demo", "Demo consultation" and "fictional demo consultation" unchanged; the consultation i18n tickets own them. #104 also edits the fetch line in `components/consultation/VisitQuestions.tsx` to meet its AC3.
- **Consequence:** the consultation copy still says demo until those tickets land, and `VisitQuestions.tsx` is in both #104's and the consultation tickets' scope.

## i18n catalogs (#116)

- **Provider mount:** `AppShell` needs `t` for its own markup and must keep its skip link in its own return (a11y gate), so it calls `useLocaleState()` and mounts `<LocaleProvider value={...}>` around its markup instead of a separate wrapper component.
- **Catalog shape:** keys carry the feature prefix inside each catalog (`shell.nav.today`) so `messages/index.ts` merges catalogs by spread without nesting.
- **check-i18n prose rule:** a literal fails when it holds any word of two or more letters other than the brand names `sva`, `Sva`, `Ayu`.

## 2026-12-10: SOS and emergency card endpoints (M2-14)

- **Contract mapping:** the issue assumed names; the frozen contracts win. `SosRequest` has `locale` and no `accuracyM`; `SosResponse` is `{ sosId, status: pending|sent|cancelled, sendAfter, recipientCount }` (zero recipients is `pending` with `recipientCount: 0`, not `no_recipients`); `SosCancelResponse` is `{ sosId, status, cancelled }`, so `too_late` is `status: "sent", cancelled: false` and `already_cancelled` is `status: "cancelled", cancelled: true`.
- **Templates:** the outbox uses the existing `sos_alert` id (not `sos.alert`). No cancelled template exists and `src/notify/**` is not this ticket's file, so the follow-up is enqueued as `generic_update` with params `{ sosId, subjectId, kind: "sos_cancelled" }` and key `soscancel:<sosId>:<recipient>:<channel>`. Swap to a dedicated `sos_cancelled` template when #155 adds it. `sos_alert` still has no vars loader (name, time), so the worker cannot render it until #155 registers one.
- **Location** is rounded to 2 decimals (about 1.1 km), because `sos_events.approx_lat/lng` is `numeric(5,2)`; the asked 3 decimals cannot be stored. `accuracyM` is not in the contract.
- **Cancel outcome is decided by row status, not the clock:** pending and failed rows are cancelled under a status guard; any `sending` or `sent` row makes it `too_late` and gets a follow-up. A cancel after the window but before the worker ran still sends nothing.
- **Errors:** SOS bodies and stale or future `triggeredAt` (over 20 min old, over 2 min ahead) are 422 `INVALID_INPUT` as the issue asks; card bodies are 400 like other routes, and over 4 KB is 413. Caregivers in the circle without the permission get 403; strangers and admins get 404. Rate limits (5 per subject per hour, 20 per account per day) count only authorized, non-replayed triggers so strangers cannot use up the owner's budget.
- **Channels:** a recipient gets a push row if they have an unrevoked push subscription and a Telegram row if their Telegram link is not unlinked; neither means no row.

## 2026-12-10: Sync-ready IndexedDB records (M0-14)

- **Pre-created stores:** `inbox`, `documents`, `documentBlobs` (keyed by the document's `id`), `bills`, `refills`, `civicCards` use keyPath `id`; `sharing` and `emergencyCard` use keyPath `profileId`. All have a `profileId` index. Later tickets replace the stub schemas in `lib/db/stubs.ts` and never bump `DB_VERSION`.
- **Ids:** `newId()` (UUIDv7) only for local ids the contracts do not validate (retention consent ids, default observation and symptom ids). `profiles.id`, `consultations.id`, transcript segment and proposal ids stay UUIDv4 because the contracts `Uuid` is v4-only. `deviceId` is a v4 from `crypto.randomUUID()`.
- **Not stamped:** `candidates` rows (including notes) are the contract `CandidateRecord`, a strict object we may not extend, so `applyMedication`, corrections and `NoteRepository.keep` store them unstamped. `transcriptRevisions` are add-only and keep `savedAt`; the schema accepts stamp fields but nothing writes them. Copies made by `carrySameSlot` keep the source row's stamp.
- **Deletion:** `DELETION_STORES` (and the deletion preview the UI labels) stays the 14 v7 stores, because the delete screen in `components/` keys labels by it and is outside this ticket. `WIPE_STORES` adds the pre-created stores; a profile delete removes their rows of that profile and a reset clears them. A feature that fills one of them adds it to `EXPORT_STORES` (and a label) instead.
- **Sync modes:** `meta`, `snoozes` and `documentBlobs` are `local_only`; `sharing` is `server_mirrored`; everything else is `sync_eligible`. A profile delete keeps `meta.deviceId`; a reset clears it and the next write mints a new one.
## 2026-12-10: Blood component compatibility table (#173)

- **Choice:** compatibility data is used for donor notification matching only; Sva does not display it as advice. Blood banks cross-match and the blood centre decides.
- **Sources:** NSBC 2022 clause 8.12 and Australian Red Cross Lifeblood "Component compatibility" (the UK Transfusion Handbook could not be read). Where they differ, the narrower donor set is encoded: platelets exact ABO and RhD only, whole blood same ABO, no low-titre plasma exceptions.
- **Correction:** the ticket's plasma example was reversed; the sources say an O patient accepts any ABO plasma and an AB patient only AB plasma, which is what is encoded and tested.
- **2026-12-10, Ayu levels (#128):** without a live level, `speaking` holds `scaleY(0.6)` and `listening` holds raised gills; the old fixed talk, gill pulse and frond flutter loops were removed so no motion is invented. `phase: "paused"` maps to `idle` (or `sleeping` when offline). Meters on one `HTMLAudioElement` share its source node and the last to stop closes the `AudioContext`. `apps/web/AGENTS.md` still says the avatar is never a level meter; that line needs updating by its owner.

## 2026-12-10: #117/#119 shared files

- **Shared files:** a foundation commit created and registered the language and account catalogs; the Settings account mount, Onboarding sign-in link and `MIGRATED_DIRS` entries landed in one integration commit.
- **CI ordering:** web tests run before build, so the built-client privacy scan skips; left to #111.
## 2026-12-10: Early-access copy choices (#103)

- **Settings notice:** a static card is the first item inside `.settings-grid`, under the page header and above the Emergency card, so it sits in the grid like the other cards. Onboarding and Settings are the only places with the exact early-access sentence, as SPEC 2.3 requires.
- **"What comes next":** lists only items from SPEC section 3 milestones (M1 voice, M2 care links, M5 Android reminders). The ticket's "testing with real patients" item is not a milestone item (it is the SPEC 12.3 clinical gate), so it is dropped.
- **Malayalam and Hindi wording:** About says some wording is still marked for native review, since the ticket ships those strings as needing review. No translation is added here.
- **Not changed:** `EXPORT_NOTICE` in `lib/db/export.ts` still reads "Fictional demo data" because tests assert it. `apps/web/AGENTS.md` still names "Reset demo" in its deletion section; its owner should update it.

## 2026-12-10: M1 i18n coverage and metadata titles (#131 to #143)

- **Metadata titles:** server-component pages that export `metadata` translate their PageHeader through a small exported client wrapper that calls `useT()` (VisitsHeader, MedicinesView, ReadingsHeader, ConsultationPageHeader). Metadata titles stay English, because Next metadata cannot call hooks.
- **Directory coverage:** `check-i18n` only walks directories, so `MIGRATED_DIRS` lists whole directories only. Directories added: `components/consultation`, `app/consultation`, `components/receipt`, `components/readings`, `app/readings`, `components/ui`, `components/today`, `app/medicines`, `app/appointments`.
- **Uncovered files:** these M1 files are not in a fully migrated directory, so the check does not cover them yet: `app/page.tsx` (the `app/` directory holds other pages), `components/TodayDoses.tsx`, `components/TodayMeasurements.tsx`, `components/TodayMedications.tsx`, `components/TodayNotes.tsx`, `components/TodayDate.tsx`, `components/RecordMeasurement.tsx`, `components/RecordSymptom.tsx`, `components/FollowUps.tsx`, `components/VisitPreparation.tsx`, `components/EmergencyCard.tsx`, `components/AdherenceStrip.tsx`, `components/SinceYesterday.tsx`, `components/ayu/UrgentHelp.tsx` (the `ayu/` directory holds AskAyu and AyuAvatar, which are not in this list). Add them to the check when their directory is fully migrated or the script supports file paths.

## 2026-12-10: Care circle wave (#147, #148, #150)

- **Contract names win:** where a ticket names a response or summary field differently from `contracts/ts/src/server/*.ts`, the shared contract names are used, and every payload is validated with the contract schemas from `@sva/contracts`.
- **Dose status:** `snoozed` maps to `due` in `SharedDoseStatus`, so family never sees a separate snoozed state.
- **Synthetic flag:** `PutSubjectRequest.synthetic` is always `true` during early access, because only made-up data is shared.
- **Entry point:** the circle is reached from a Settings card, not a fifth bottom-bar item, because the bar is laid out for four items.
- **Sharing store:** `sharing` moved from wipe-only to `EXPORT_STORES`, and `WIPE_STORES` is deduplicated so the store is listed once.
