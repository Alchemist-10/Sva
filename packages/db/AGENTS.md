# packages/db

The single owner of the PostgreSQL schema for the Sva server (`@sva/db`): Drizzle tables, committed SQL migrations, the migrator, the UUIDv7 generator, the erasure registry and idempotent seeds.

## Boundaries

- Imported only by `apps/server` (`"@sva/db": "file:../../packages/db"`). The web app never imports it; health records stay on the device (ADR 0004).
- The server stores only what `SPEC.md` 6.3 lists. No table holds audio, transcripts, medicine strengths, doses, readings or free-form health text.
- Authorization (`can()`), audit writing and HTTP live in `apps/server`, not here.

## Conventions

- **Ids:** `uuid` primary keys default to Postgres 18 `uuidv7()`; app code mints ids with `newId()`. `subjects.id` is the device profile id (v4 today, v7 later): no default, no version check.
- **User ids are `text`:** Better Auth owns `user.id` as text holding a UUIDv7 string, so every `*_user_id`, `created_by`, `granted_by` and similar column is `text` referencing `"user"(id)`.
- **Time:** `timestamptz` everywhere; `date` only for local calendar dates; `time` only for local wall-clock times.
- **Enums:** text columns with a CHECK. Add a value by an expand migration; never rename or drop one that released code writes.
- **Append-only:** `consent_events` and `audit_log` are never updated or deleted by app code.

## Free-form columns (the only ones)

| Column | Restriction |
| --- | --- |
| `audit_log.meta` | ids and enums only, never health content |
| `notification_outbox.params` | ids and enums only; templates render text at send time |
| `inbox_relay.body` | user-sent text, 1 to 4000 chars, never audio; deleted on claim or after 7 days |

`shared_summaries.payload` and `emergency_cards.fields` are JSON validated by contracts in `contracts/ts`, holding only fields the owner consented to share.

## Better Auth tables

`src/schema/auth.ts` is ported from the Better Auth CLI output for `better-auth.config.ts` (same plugins as the server: `emailOTP`, `bearer`, `jwt`, `admin`). TypeScript property names are what the adapter reads; do not rename them. To check for drift after a Better Auth upgrade:

```sh
npx -y auth@<version> generate --config better-auth.config.ts --output /tmp/auth-gen.ts -y
```

then diff against `src/schema/auth.ts` (column types here are `timestamptz`, and `user` has extra columns and a role CHECK).

## Erasure

`src/erasure.ts` lists every table with a `subject_id` or a `*user_id` column and what erasure does to it (`delete`, `anonymise`, `mark_erased`, `retain`). A schema test fails when a new table or column is missing. Add the entry in the same change as the table.

## Migrations

- Generate only after merging the latest `origin/main`: `npm run generate -- --name <what>`. If the journal conflicts, delete your generated migration and regenerate.
- Change the schema, never the generated SQL. Never edit an applied migration.
- Expand then contract: never drop or rename a column that released code reads.
- `migrate()` takes a Postgres advisory lock, so concurrent runs are safe.

## Commands

Postgres for tests (PG18 for `uuidv7()`; use another host port if 5432 is taken):

```sh
docker run --rm -d --name sva-pg -e POSTGRES_USER=sva -e POSTGRES_PASSWORD=sva -e POSTGRES_DB=sva -p 127.0.0.1:5432:5432 postgres:18.7-bookworm
export DATABASE_URL=postgres://sva:sva@127.0.0.1:5432/sva
npm ci && npm run typecheck && npm run check && npm test
npm run migrate
```

Integration tests create and drop a throwaway database per run; they are skipped when `DATABASE_URL` is unset. Node 24 or newer.

## Traps

- `npm ci` needs `legacy-peer-deps=true` (`.npmrc`) for vitest 4 optional peers.
- A CHECK on `text[]` needs `ARRAY[...]::text[]`; use `textArray()` from `src/schema/common.ts`.
- `bytea` lives in `src/schema/common.ts` to avoid a circular import between `care.ts` and `consent.ts`.
