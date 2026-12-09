# Data layer, auth and RBAC for Sva 1.0

## Question

What data layer, auth and RBAC should Sva 1.0 adopt now so a later move to sync, E2EE backup or more roles is not a migration? Constraints: health records stay canonical in IndexedDB on the device; a small server Postgres holds accounts, roles (patient, caregiver, admin), caregiver links and invites, emergency contacts, consented shared summaries, notification outbox, Telegram link tokens, blood-donor opt-ins and an audit log; Next.js 16 plus FastAPI; one ~4 GB Azure VM.

## Short answer

- **Account API lives in Next.js route handlers (TypeScript), one schema owner: Drizzle in `apps/web` (or a `packages/db` workspace).** FastAPI never connects to the account Postgres. It stays a stateless speech/extraction service and only verifies a short-lived JWT (JWKS) if an endpoint needs to know who is calling. Reason: the best auth library is TS-only, so the auth tables are generated from TS no matter what; a second ORM in Python would mean two owners.
- **ORM and migrations: Drizzle (drizzle-orm + drizzle-kit), pinned to an exact 1.0 rc version.** Migrations are plain `.sql` files in git, so lock-in is low. Fallback if rc churn hurts: pin 0.45.x. Prisma 7 is a fine ORM but needs `prisma.config.ts`, a driver adapter and a separate generator step for no gain here; SQLAlchemy+Alembic would put the schema in the wrong language.
- **Auth: Better Auth** (TS, Drizzle adapter, plugins for email OTP, magic link, passkey, phone OTP, admin, bearer, JWT). Auth.js is security-patch-only under the Better Auth team and Lucia is deprecated. Better Auth joined Vercel on 2026-07-07 and says it stays open source; treat that as a watch item, not a blocker.
- **Login methods in order:** (1) email one-time 6-digit code (not magic link; links break across in-app browsers and Capacitor), (2) Telegram login via OIDC (Telegram now supports OpenID Connect with PKCE) which doubles as the Telegram link, (3) passkeys as an upgrade after first login. Defer phone OTP: DLT registration (entity, sender header, template, telemarketer chain) is a multi-day vendor process. Option: assisted onboarding where a caregiver invites the patient with a code or Telegram deep link.
- **Admin bootstrap:** idempotent seed script run after migrations, promoting emails listed in `SVA_ADMIN_EMAILS` only once that email is verified. Never auto-promote at login time.
- **Sessions:** httpOnly SameSite=Lax cookies for the PWA; bearer token (Better Auth bearer plugin) held in native secure storage for the Capacitor APK. Short-lived JWT for FastAPI.
- **RBAC: one global `role` on the user (only `admin` is truly global) plus resource-scoped grants.** A person can be patient and caregiver at once, so do not make patient/caregiver exclusive account types. Authority comes from `care_links` rows with explicit scopes, checked by one `can()` function. Postgres RLS is a backstop on the few care-sharing tables, not the primary check.
- **Make `subjects.id` equal the local IndexedDB profile id (UUID).** This single choice removes any server-to-local ID mapping, ever.
- **Sync: do nothing now except conventions.** Custom outbox plus client-side encryption is the likely endpoint, because every off-the-shelf engine here needs server-readable data to evaluate sync rules. Adopt UUIDv7 ids, `updatedAt`, `rev`, `deletedAt`, `deviceId` and single-writer stamping now (section 6).
- **Postgres 18 (current 18.7, pin the minor), in Docker on the VM with about 768 MB cap, nightly encrypted `pg_dump` to blob storage, tested restore.**
- **DPDP:** append-only consent events with purpose and notice version, withdrawal as a first-class event, erasure path for every server table, audit log kept at least one year then purged, breach reporting runbook (72 h detailed report to the Board).

## 1. Where the account API lives

| Option | Verdict |
|---|---|
| Next route handlers + Better Auth + Drizzle | Recommended. One language for auth, schema, queries, Zod types shared with `contracts/ts`. Same-origin cookies, no CORS. |
| FastAPI owns accounts (SQLAlchemy + Alembic) | Rejected. Better Auth and its adapters are TS; you would either self-roll auth or run Better Auth as a separate Node service anyway. |
| Separate Node service (Hono/Fastify) | Not now. Same code as route handlers but one more container on 4 GB. Revisit if the Telegram worker or outbox worker needs its own process (it will, see below). |

Layout (Inference, fits the repo):

- `apps/web/db/schema/*.ts`: Drizzle schema, single source of truth.
- `apps/web/db/migrations/`: generated SQL, committed, reviewed.
- `apps/web/server/auth.ts`: Better Auth instance. `apps/web/server/authz.ts`: `can(user, action, subjectId)`.
- `apps/web/app/api/v1/...`: account API route handlers. Every handler calls `can()`; every mutation writes an `audit_log` row in the same transaction.
- `workers/notify` (small Node process, same Drizzle schema imported): drains `notification_outbox` with `FOR UPDATE SKIP LOCKED`, runs the Telegram bot (grammY or similar). This is a second container, not a second schema.
- FastAPI: verifies Bearer JWT via the Better Auth JWKS endpoint (`/api/auth/jwks`, default EdDSA/Ed25519, 15 min default lifetime, check `iss`/`aud`, refetch JWKS on unknown `kid`). The docs have no Python example; use PyJWT/jwcrypto. Check that your Python JWKS library handles the key type you pick; choose ES256 or EdDSA, not the ML-DSA options.

## 2. ORM and migrations

| | Drizzle | Prisma 6/7 | SQLAlchemy + Alembic |
|---|---|---|---|
| Language fit | TS, same as Better Auth | TS | Python (wrong side) |
| Better Auth adapter | First-class | First-class | None |
| Migration artefact | Plain SQL folders | Plain SQL | Python scripts |
| Status (2026-12-10) | v1 is still `rc` per official docs (`npm i drizzle-orm@rc drizzle-kit@rc`); 0.45.x was `latest` as of a March 2026 third-party note | Prisma 7.0 GA 2025-11-19; Rust-free client default; needs `prisma.config.ts`, driver adapters, no auto `.env` loading | Stable, irrelevant here |
| RLS / raw SQL | Write raw SQL in a migration, fine | Same | Same |

Drizzle 1.0 rc notes (verified from the upgrade page): each migration is a folder with `migration.sql` and `snapshot.json`, no `_journal.json`, history table gains `name` and `applied_at`, keep folder names stable. Pin exact versions (no `^`) and commit the lockfile.

Migration strategy:

1. `drizzle-kit generate` on every schema change; review the SQL; commit.
2. Apply at container start via a one-shot `migrate` service (`drizzle-kit migrate` or the programmatic migrator) that runs before `web`. Never `push` outside local dev.
3. Expand/contract only: add nullable columns, backfill, then tighten in a later release. Never rename or drop in the same release the code stops using it. This keeps the APK (which lags web) safe against schema changes.
4. Hand-written SQL migrations for what Drizzle cannot express: RLS policies, CHECK constraints, the append-only trigger, partial indexes, roles.
5. Seeding: `scripts/seed-admin.ts` (idempotent upsert, admin emails from env, requires verified email) and `scripts/seed-demo.ts` (synthetic only, dev/demo flag). Never seed in a migration.

## 3. Auth choice

Verified facts:

- Auth.js (NextAuth) was handed to the Better Auth team on 2025-09-22; new projects are advised to use Better Auth; Auth.js gets security patches and urgent fixes only.
- Better Auth announced on 2026-07-07 that it joins Vercel, keeps open source, and will maintain Auth.js and plan user migration over time.
- Lucia v3 was deprecated (announced Oct 2024), now a learning resource. Do not use.
- Better Auth plugins relevant here: phone number (OTP needs your own `sendOTP` and SMS provider), email OTP (`sendVerificationOTP` callback), magic link, passkey (separate package, HTTPS and RP ID must match host), bearer, JWT, admin (user management, ban, impersonation, per community docs).
- Telegram's current login is OIDC (discovery at `https://oauth.telegram.org/.well-known/openid-configuration`, auth code + PKCE S256, `openid` scope, ID tokens RS256 by default, verify `iss`, `aud` = bot id, `exp`). Client id/secret from @BotFather.

Passwordless for older Indian users (Inference):

| Method | Fit | Cost | Note |
|---|---|---|---|
| Email code | Good if they have email; many older users do not | Free with any SMTP/Resend-class provider | Primary |
| Telegram OIDC | Good if the family already uses Telegram; also the SOS channel | Free | Wire via Better Auth generic OAuth/OIDC plugin; also writes `telegram_identities` |
| Passkey | Excellent UX once enrolled (biometric/PIN) | Free | Enroll after first login; Android Capacitor passkeys need Digital Asset Links and a native credential bridge, a spike item |
| Phone OTP (SMS) | Best fit for India | DLT registration, per-SMS fees (rate not verified) | Defer; keep `phone` column nullable on `user` |
| WhatsApp OTP | Possible later | Business API | Covered by another research file |
| Caregiver-sponsored invite | Handles patients with no email | Free | Invite token (code or QR or Telegram deep link) creates the link and onboards |

Cookies vs tokens for Capacitor (Inference, not verified against a Capacitor+Better Auth guide): the WebView origin (`https://localhost` or `capacitor://localhost`) is cross-site to the API, so SameSite cookies are unreliable; use the bearer plugin, store the token in secure storage (Keystore-backed plugin, not plain Preferences), and rotate. If the APK instead loads the live site via `server.url`, cookies work but offline shell is lost. Decide in the Capacitor research.

Rejected: self-rolled sessions. Doable (Lucia's guide) but you then own rate limiting, token rotation, passkey and OAuth code for no benefit.

## 4. RBAC model

Principles:

- Global role only for platform authority: `user` (default) or `admin`. "Patient" and "caregiver" are relationships, not account types.
- `subjects` are the people whose health data exists (id = local profile UUID). A subject has one `owner_user_id` (the user who created it). An owner can be the patient or a caregiver managing a parent without that parent having an account (`claimed_by_user_id` later when the parent signs up).
- Access for others = `care_links` rows with scopes. No link, no access. Admin can see accounts and audit, never shared summaries or subject content (needs break-glass, audited; Inference, default deny).
- Scopes are strings from a code-defined catalogue, validated by CHECK: `view_adherence`, `view_summary`, `receive_sos`, `receive_missed_dose`, `manage_reminders`, `edit_emergency_card`.
- Owner always has all scopes implicitly (checked in `can()`, not stored).
- Patient can revoke any link instantly; revocation is a state change with timestamp, never a delete (audit).

## 5. Concrete initial schema (Drizzle-like SQL)

Conventions: `uuid` PKs generated app-side with UUIDv7 (Postgres 18 also has native `uuidv7()` as column default for rows inserted by SQL); `timestamptz` everywhere; `created_at`/`updated_at`; soft-state columns instead of deletes where audit matters. Better Auth owns `user`, `session`, `account`, `verification`, `passkey`, `jwks`: generate them with its CLI into the Drizzle schema, then add `role`, `phone`, `locale`, `tz`, `deleted_at` via its `additionalFields`/admin plugin. Do not hand-edit those tables beyond that. Table names below that overlap are shown as `users`; use whatever Better Auth generates, and reference `user(id)`.

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;  -- gen_random_bytes for tokens

-- roles: app connects as sva_app (non-owner, no BYPASSRLS); migrations as sva_owner
-- user: (Better Auth) id text/uuid, email, email_verified, name, role text default 'user'
--   check (role in ('user','admin')), banned, locale, timezone, phone, created_at, updated_at, deleted_at

CREATE TABLE subjects (
  id               uuid PRIMARY KEY,              -- == IndexedDB profile id
  owner_user_id    text NOT NULL REFERENCES "user"(id),
  claimed_by_user_id text REFERENCES "user"(id),  -- patient who later signs up
  display_name     text NOT NULL,                 -- first name or nickname, no health data
  synthetic        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  erased_at        timestamptz
);
CREATE INDEX ON subjects (owner_user_id) WHERE erased_at IS NULL;

CREATE TABLE care_links (
  id               uuid PRIMARY KEY,
  subject_id       uuid NOT NULL REFERENCES subjects(id),
  grantee_user_id  text NOT NULL REFERENCES "user"(id),
  scopes           text[] NOT NULL,
  status           text NOT NULL CHECK (status IN ('active','revoked')),
  granted_by       text NOT NULL REFERENCES "user"(id),
  consent_event_id uuid NOT NULL,                 -- FK added after consent_events
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  revoked_at       timestamptz,
  CHECK (scopes <@ ARRAY['view_adherence','view_summary','receive_sos','receive_missed_dose',
                         'manage_reminders','edit_emergency_card']::text[])
);
CREATE UNIQUE INDEX care_links_one_active ON care_links (subject_id, grantee_user_id) WHERE status='active';
CREATE INDEX ON care_links (grantee_user_id) WHERE status='active';
CREATE INDEX ON care_links USING gin (scopes);   -- optional; drop if never queried by scope

CREATE TABLE care_invites (
  id               uuid PRIMARY KEY,
  subject_id       uuid NOT NULL REFERENCES subjects(id),
  created_by       text NOT NULL REFERENCES "user"(id),
  token_hash       bytea NOT NULL UNIQUE,         -- sha256(token); token never stored
  scopes           text[] NOT NULL,
  invitee_hint     text,                          -- masked email/phone for UI only
  expires_at       timestamptz NOT NULL,
  accepted_by      text REFERENCES "user"(id),
  accepted_at      timestamptz,
  cancelled_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON care_invites (subject_id) WHERE accepted_at IS NULL AND cancelled_at IS NULL;

CREATE TABLE emergency_contacts (
  id               uuid PRIMARY KEY,
  subject_id       uuid NOT NULL REFERENCES subjects(id),
  name             text NOT NULL,
  relationship     text,
  phone_e164       text,
  telegram_user_id bigint,
  linked_user_id   text REFERENCES "user"(id),    -- set when the contact has an account
  notify_on_sos    boolean NOT NULL DEFAULT true,
  verified_at      timestamptz,                   -- contact confirmed they agree to be listed
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  CHECK (phone_e164 IS NOT NULL OR telegram_user_id IS NOT NULL OR linked_user_id IS NOT NULL)
);
CREATE INDEX ON emergency_contacts (subject_id) WHERE deleted_at IS NULL;

CREATE TABLE consent_events (                     -- append-only
  id               uuid PRIMARY KEY,
  user_id          text NOT NULL REFERENCES "user"(id),   -- who gave it
  subject_id       uuid REFERENCES subjects(id),          -- whose data, if any
  purpose          text NOT NULL,   -- 'account','share_summary','care_link','sos_notify','donor_listing','cloud_stt','backup'
  action           text NOT NULL CHECK (action IN ('granted','withdrawn')),
  notice_version   text NOT NULL,                         -- which notice text was shown
  notice_locale    text NOT NULL,
  notice_hash      bytea NOT NULL,                        -- sha256 of rendered notice
  channel          text NOT NULL CHECK (channel IN ('web','android','telegram','assisted')),
  on_behalf_of     text REFERENCES "user"(id),            -- assisted/caregiver-recorded, or guardian for a child
  recorded_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON consent_events (user_id, purpose, recorded_at DESC);
CREATE INDEX ON consent_events (subject_id, purpose, recorded_at DESC);
ALTER TABLE care_links ADD FOREIGN KEY (consent_event_id) REFERENCES consent_events(id);

CREATE TABLE shared_summaries (
  id               uuid PRIMARY KEY,
  subject_id       uuid NOT NULL REFERENCES subjects(id),
  created_by       text NOT NULL REFERENCES "user"(id),
  consent_event_id uuid NOT NULL REFERENCES consent_events(id),
  kind             text NOT NULL,                 -- 'adherence_week','visit_prep'
  schema_version   int  NOT NULL,
  payload          jsonb,                         -- plaintext snapshot, small, synthetic-or-consented
  ciphertext       bytea,                         -- future: E2EE payload
  key_id           text,
  audience_user_id text REFERENCES "user"(id),    -- null = any active care_link with view_summary
  expires_at       timestamptz NOT NULL,
  revoked_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK ((payload IS NOT NULL) <> (ciphertext IS NOT NULL))
);
CREATE INDEX ON shared_summaries (subject_id, created_at DESC) WHERE revoked_at IS NULL;

CREATE TABLE telegram_identities (
  user_id          text PRIMARY KEY REFERENCES "user"(id),
  telegram_user_id bigint NOT NULL UNIQUE,
  chat_id          bigint NOT NULL,
  linked_at        timestamptz NOT NULL DEFAULT now(),
  unlinked_at      timestamptz
);

CREATE TABLE telegram_link_tokens (
  id               uuid PRIMARY KEY,
  user_id          text NOT NULL REFERENCES "user"(id),
  token_hash       bytea NOT NULL UNIQUE,         -- deep link /start <token>
  expires_at       timestamptz NOT NULL,          -- 10 min
  used_at          timestamptz
);

CREATE TABLE device_tokens (                      -- FCM etc. for the APK
  id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES "user"(id),
  platform text NOT NULL, token text NOT NULL UNIQUE,
  last_seen_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz
);

CREATE TABLE notification_outbox (
  id               uuid PRIMARY KEY,              -- uuidv7: roughly time-ordered
  dedupe_key       text NOT NULL UNIQUE,          -- e.g. 'sos:<sosId>:<recipient>:telegram'
  channel          text NOT NULL CHECK (channel IN ('telegram','push','email','whatsapp','sms')),
  recipient_user_id text REFERENCES "user"(id),
  subject_id       uuid REFERENCES subjects(id),
  template         text NOT NULL,                 -- key into localized templates
  params           jsonb NOT NULL DEFAULT '{}',   -- ids and enums only, no medicine names or values
  priority         smallint NOT NULL DEFAULT 5,   -- sos = 0
  status           text NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','sending','sent','failed','dead','cancelled')),
  attempts         int  NOT NULL DEFAULT 0,
  next_attempt_at  timestamptz NOT NULL DEFAULT now(),
  locked_at        timestamptz,
  sent_at          timestamptz,
  last_error       text,                          -- sanitized
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbox_due ON notification_outbox (priority, next_attempt_at) WHERE status IN ('pending','failed');
-- worker: UPDATE ... WHERE id IN (SELECT id FROM notification_outbox WHERE status='pending'
--   AND next_attempt_at<=now() ORDER BY priority, next_attempt_at LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING *

CREATE TABLE blood_donor_optins (
  user_id          text PRIMARY KEY REFERENCES "user"(id),
  blood_group      text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  district_code    text NOT NULL,                 -- coarse, district level only
  available        boolean NOT NULL DEFAULT true,
  consent_event_id uuid NOT NULL REFERENCES consent_events(id),
  opted_in_at      timestamptz NOT NULL DEFAULT now(),
  withdrawn_at     timestamptz
);
CREATE INDEX ON blood_donor_optins (district_code, blood_group) WHERE withdrawn_at IS NULL AND available;

CREATE TABLE audit_log (                          -- append-only
  id               uuid PRIMARY KEY,
  at               timestamptz NOT NULL DEFAULT now(),
  actor_user_id    text,                          -- null = system
  actor_role       text,
  action           text NOT NULL,                 -- 'care_link.create','summary.view','sos.send','admin.ban',...
  subject_id       uuid,
  resource_type    text, resource_id text,
  outcome          text NOT NULL CHECK (outcome IN ('ok','denied','error')),
  ip_hash          bytea,                         -- HMAC(ip, rotating pepper); not raw IP
  meta             jsonb NOT NULL DEFAULT '{}'    -- ids/enums only; never health content
);
CREATE INDEX ON audit_log (subject_id, at DESC);
CREATE INDEX ON audit_log (actor_user_id, at DESC);
CREATE INDEX ON audit_log USING brin (at);
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log, consent_events FROM sva_app;
```

Notes (Inference unless stated):

- Store only token hashes (`sha256`); compare in constant time; tokens at least 128 bits.
- Better Auth ids are strings by default; set its `generateId` to UUIDv7 so every `user_id` is the same type and use `uuid` columns throughout. Pick this on day one, it is painful to change.
- Partial indexes keep the hot paths small; at this scale (hundreds of users) indexes beyond these are premature.
- `shared_summaries.payload` must contain only the consented, minimal fields; never transcripts or audio. Table has plaintext and ciphertext columns so E2EE later is additive.
- No `sos_events` table: an SOS is a set of outbox rows with `priority=0` plus audit rows. Add a table only if you need acknowledgement tracking.

### Authorization function

```ts
// server/authz.ts, the only place that decides access
can(user, "view_adherence", subjectId):
  user.role==="admin" -> false (admins do not read subject data)
  subject.owner_user_id===user.id || subject.claimed_by_user_id===user.id -> true
  exists care_links where subject_id, grantee_user_id=user.id, status='active', scopes @> {scope}
```

### RLS (defence in depth)

- Useful only if the app role cannot bypass it: connect as `sva_app` (not owner, no BYPASSRLS), and `FORCE ROW LEVEL SECURITY` on tables you protect, because the table owner bypasses RLS by default.
- Each request runs in a transaction with `SELECT set_config('app.user_id', $1, true)` (transaction-local). Policy example: `USING (EXISTS (SELECT 1 FROM care_links l WHERE l.subject_id = shared_summaries.subject_id AND l.grantee_user_id = current_setting('app.user_id', true) AND l.status='active' AND 'view_summary'=ANY(l.scopes)))`.
- Apply to `shared_summaries`, `emergency_contacts`, `care_links`, `blood_donor_optins` only. Leave Better Auth tables and `audit_log` writes outside RLS (its adapter uses a plain connection; mixing breaks login).
- Verdict: worth a half day after the schema is stable, not at the start. A pooled connection forgetting `set_config` fails closed (no rows), which is the safe direction. Pool size 10 or fewer, no PgBouncer needed (session-level settings would be a problem with transaction pooling; `set_config(..., true)` is safe there).

## 6. Local-first sync: keep the door open

Current state (verified from repo): IDs are already UUIDs for profiles, consultations, candidates; some deterministic composite string ids (`<candidateId>:v<n>`, `<planId>:<localDate>:<slot>`); `createdAt` ISO strings; every profile-scoped row has `profileId`; single-writer repository pattern; `EXPORT_STORES` and `DELETION_STORES` lists; `DB_VERSION` 7; zod `strictObject` validation on read that skips invalid rows.

Options (status as found now; "plaintext" means the server must read the data to apply sync rules):

| Engine | Status | Local store | Fits E2EE records? | Verdict |
|---|---|---|---|---|
| PowerSync | Open Edition (Functional Source License) self-hostable; web SDK is SQLite (WASM) with optional ChaCha20 at-rest key | SQLite, not your IndexedDB | App-level E2EE possible (sync ciphertext, decrypt in memory or local-only table) but sync rules cannot see inside | Needs a rewrite of the local store to SQLite. Heavy. |
| ElectricSQL | 1.0 GA Mar 2025, read-path sync for Postgres; writes go through your API | Any (you build it) | Needs Postgres rows readable by shapes | Requires server copy of records. Conflicts with "device canonical". |
| Zero (Rocicorp) | 1.0 stable declared (InfoQ, June 2026) | Own store | Server runs queries on Postgres, plaintext | Same objection. Replicache is in maintenance mode, skip. |
| Dexie Cloud | SaaS or paid closed-source on-prem (Node + Postgres) | IndexedDB (Dexie) | No built-in E2EE; community `dexie-encrypted` middleware | Lowest-effort if the app moved to Dexie, but vendor-hosted plaintext; pricing not verified. |
| RxDB, Triplit | Not researched | | | Unknown, not recommended without checking. |
| Custom outbox + E2EE blobs | Build it | IndexedDB as today | Yes: server stores opaque encrypted change records per subject | Best match to DPDP minimisation and "device canonical". Cost: you write merge logic. Feasible because most stores are append-only. |

Recommendation: do nothing now beyond conventions; plan the later endpoint as custom per-subject encrypted change log (client encrypts with a key it holds; server stores `(subject_id, change_id uuidv7, device_id, ciphertext, key_id)`). Append-only stores are grow-only sets (no conflicts): `transcriptRevisions`, `doseReports`, `observations`, `symptoms`, `consents`. Plans are immutable versions with one mutation (`superseded*`). Only `profiles`, `reminderPrefs`, `snoozes`, candidate status need last-writer-wins by `(rev, deviceId)`. (Inference.)

### Conventions to apply to IndexedDB stores now

1. **IDs:** new rows get UUIDv7 (lowercase canonical string). Keep deterministic composite ids where they exist (they converge across devices, which is the best idempotency for sync) but they must be built from UUID parts. Never use auto-increment keys. Check that zod `z.uuid()` accepts v7 in the pinned zod version before shipping (Inference: zod 4 accepts RFC variant v1-v8).
2. **Timestamps:** every mutable row gets `createdAt` and `updatedAt` (ISO UTC `Z`). Date-only values stay `YYYY-MM-DD` as AGENTS.md already requires; do not mix.
3. **Revision counter:** `rev` integer, starts at 1, incremented by the repository on every write. Compare `(rev, updatedAt, deviceId)` for LWW later.
4. **Origin:** `deviceId` (UUIDv7 generated once, stored in `meta`) stamped on each write. Add `meta.deviceId` now.
5. **Tombstones:** reserve optional `deletedAt`. Today `deletion.ts` hard-deletes (correct for DPDP erasure, keep it). Once sync exists, deletion of a synced subject writes a minimal tombstone `{id, profileId, deletedAt, rev}` and removes all content. No tombstone needed until sync is enabled.
6. **Row schema version:** optional `v` integer per row so rows written by a newer app on another device can be recognised and held, not dropped.
7. **One stamping function:** put `stamp(row, deviceId, now)` in `apps/web/lib/db/idb.ts` and call it from each single-writer repository. No other code writes rows (already the rule), so this is a small change.
8. **Lazy, no rewrite in `upgrade`:** AGENTS.md forbids rewriting user data in upgrade; add the new fields as optional in zod, stamp on next write, bump `DB_VERSION` only if a new store is added. Rollout order matters: because reads use `strictObject` and skip invalid rows, ship a release that accepts the new optional fields before any release that writes them, or an older tab/APK will silently hide rows.
9. **Sync registry:** reuse `EXPORT_STORES` as the list of syncable stores with a per-store `mode: 'append-only' | 'lww' | 'immutable-versioned'`. Local-only stores (`meta`, `snoozes`, `reminderPrefs` arguably) are marked `local`.
10. **No derived data in storage** (already true for dose occurrences), no blobs, no audio.
11. **Server link:** `subjects.id` = `profiles.id`; never create a second identifier for a person's profile.
12. **Encryption-ready:** keep all synced content inside the profile record or rows keyed by `profileId` so one data key per profile can cover them. AGENTS.md says records are not encrypted at rest; keep saying so until true.

## 7. Postgres on a 4 GB VM

- Version: PostgreSQL 18 (docs list `uuidv7()` natively). Current minor appears to be 18.7 (PostgreSQL announcement file dated 2026-11-12 per its URL, not stated in text; 18.5 was never released; 18.6 on 2026-08-13). PG14 is end-of-life. Pin the exact image tag.
- Docker gotcha (verified, Docker Hub): for 18+ the image `VOLUME` and `PGDATA` changed; mount your volume at `/var/lib/postgresql` (not `/var/lib/postgresql/data`).
- Budget (Inference): Whisper base + IndicConformer + Next + worker + OS will compete; give Postgres a 768 MB container limit.

```conf
shared_buffers = 192MB
effective_cache_size = 768MB
work_mem = 4MB
maintenance_work_mem = 64MB
max_connections = 30
wal_compress = on
checkpoint_timeout = 15min
max_wal_size = 1GB
random_page_cost = 1.1
log_min_duration_statement = 500
```

- Backups: nightly `pg_dump -Fc` piped through `age` to Azure Blob (or any object store), keep 7 daily and 4 weekly; run a restore into a scratch DB monthly and record the result. WAL archiving/PITR is overkill for a showcase; revisit if real users arrive. Keep the dump key off the VM.
- Disk: put PG data on the managed data disk or at least not on tmpfs; check `df -h` before builds (project rule).
- Do not expose 5432 publicly; docker network only.

## 8. DPDP shaping the schema

Verified (secondary legal summaries; confirm against the Gazette text): DPDP Rules notified 2025-11-13/14; Rules 1, 2, 17-21 in force on notification; Rule 4 (consent managers) after one year (Nov 2026, one source says a later notified date); most obligations (Rules 3, 5-16, 22, 23) from 2027-05-13. Consent notice must itemise data, state purposes, be separate and plain, and give withdrawal and complaint routes. Breach: inform principals without delay; detailed report to the Board within 72 hours; no harm threshold. Logs and related data kept at least one year then erased unless another law requires longer. Parental consent verification for children's data (Rule 10); health is among classes with Fourth Schedule exemptions, check applicability with counsel. Data principals can nominate another person (Rule 14).

Schema consequences:

- **Consent:** `consent_events` is append-only with purpose, action, notice version/locale/hash, channel and `on_behalf_of`. Current consent = latest event per `(user, subject, purpose)`. Every feature that sends data off-device or to another person (care link, shared summary, donor listing, SOS to a contact, cloud STT, backup) references a `consent_event_id` or checks the latest event. Withdrawal sets `revoked_at` on dependants in the same transaction.
- **Purpose limitation:** purposes are an enum in code and a CHECK/lookup, not free text. Blood-donor data is used only for donor matching; do not join it to anything else.
- **Erasure:** a `deleteAccount(userId)` job must cover every table above: hard-delete `telegram_*`, `device_tokens`, `blood_donor_optins`, `emergency_contacts`, `shared_summaries`, `care_invites`; anonymise `audit_log.actor_user_id` rather than delete (log retention); delete `user` and `session` rows; mark `subjects.erased_at` and tell the device to wipe. Test: a CI check that every table with `user_id` or `subject_id` is listed in the erasure job (same trick as `tests/deletion.test.ts` locally).
- **Audit retention:** keep at least one year, then purge by a scheduled job (monthly partitions or `DELETE ... WHERE at < now() - interval '400 days'`). Audit contains ids and enums only, no health content, so retention does not conflict with erasure.
- **Minimisation:** coarse district for donors; no raw IP; outbox `params` carries ids not values; shared summaries are snapshots, expiring.
- **Children and caregivers:** `on_behalf_of` records a guardian or assisted consent; assisted onboarding by a caregiver is an `assisted` channel event. Whether verifiable parental consent applies to a given user is a legal question (not resolved here).
- **Breach runbook:** keep a one-page checklist: contain, snapshot logs, notify users, Board intimation, 72 h report. Not a schema item but required before real users.
- Synthetic data plus invited testers only for 1.0 reduces exposure, but build the structures now.

## Risks and unknowns

- Drizzle 1.0 is rc: API or migration-format churn between rcs. Mitigate with exact pins and plain SQL migrations.
- Better Auth exact current version not verified (npm page blocked); read `npm view better-auth version` and its changelog before pinning. Vercel ownership could change release cadence or licensing; low risk now.
- Capacitor session strategy and Android passkeys are unverified; need a spike.
- Telegram OIDC: confirm the Better Auth generic OAuth plugin handles Telegram's PKCE-only public/secret setup; alternative is a small custom callback.
- DPDP rule numbers and dates differ between summaries; get the Gazette PDF and ask counsel before real users. Health data and children's data classification not settled.
- Phone OTP/DLT lead time and per-SMS price not verified.
- PowerSync web storage details, RxDB, Triplit not checked; sync engine status for others taken from vendor pages and one InfoQ item.
- RLS with Better Auth's own connection was reasoned, not tested.
- Memory numbers for Postgres are estimates; measure with `docker stats` on the VM alongside Whisper.
- Zod `z.uuid()` acceptance of v7 unverified in this repo's pinned version.

## Sources

All accessed 2026-12-10.

- https://better-auth.com/blog/authjs-joins-better-auth : Auth.js handed to Better Auth, security-only maintenance, recommendation for new projects (2025-09-22).
- https://better-auth.com/blog/better-auth-joins-vercel : Better Auth joins Vercel, stays open source (2026-07-07).
- https://better-auth.com/docs/plugins/jwt : JWKS path, EdDSA default, 15 min lifetime, verification steps.
- https://better-auth.com/docs/plugins/phone-number : phone OTP needs own SMS sender (via search result).
- https://orm.drizzle.team/docs/upgrade-v1 : Drizzle v1 is rc, `@rc` tags, new migration folder format.
- https://www.prisma.io/blog/announcing-prisma-orm-7-0-0 : Prisma 7.0.0 (2025-11-19), Rust-free client, `prisma.config.ts`, adapters.
- https://wisp.blog/blog/lucia-auth-is-dead-whats-next-for-auth : Lucia deprecation (secondary).
- https://core.telegram.org/widgets/login : Telegram login via OIDC, PKCE, RS256 ID tokens, JWKS verification.
- https://www.postgresql.org/docs/18/functions-uuid.html : `uuidv7()` in PG18.
- https://hub.docker.com/_/postgres : PG18 image PGDATA/VOLUME change, tags 18.7.
- https://www.postgresql.org/message-id/attachment/208544/20261112updaterelease.md : update release naming 18.7, PG14 EOL (date inferred from filename).
- https://www.postgresql.org/docs/18/release-18-6.html : 18.6 date 2026-08-13, 18.5 not released (via search summary).
- https://electric-sql.com/blog/2025/03/17/electricsql-1.0-released : Electric 1.0 GA, read-path sync.
- https://infoq.com/news/2026/06/zero-version-1 and https://zero.rocicorp.dev/docs/release-notes/1.0 : Zero 1.0 stable.
- https://replicache.dev/ : Replicache in maintenance mode.
- https://powersync.com/blog/powersync-open-edition-release and https://docs.powersync.com/client-sdks/advanced/data-encryption : Open Edition license, encryption approach.
- https://dexie.org/cloud/docs/premium-software and https://dexie.org/docs/libs/dexie-encrypted : Dexie Cloud on-prem, no built-in E2EE.
- https://www.legal500.com/intelligence/india/privacy/a-closer-look-at-the-dpdp-rules-2025 : consent notice, breach 72 h, log retention, children, nomination.
- https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf : PIB DPDP Rules 2025 document (listed, not read; use as primary to confirm).
- https://www.plivo.com/docs/sms/concepts/dlt-registration-process : DLT stages and timing (vendor estimate).
- Local repo reads: `apps/web/lib/db/idb.ts`, `apps/web/lib/db/AGENTS.md`, `apps/web/lib/db/plans.ts` (ids, createdAt, zod strictObject).
