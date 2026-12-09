---
status: accepted
date: 2026-12-10
---

# Health records stay on the device; PostgreSQL holds only accounts and sharing

Health records (profiles, consultations, plans, doses, readings, symptoms, documents) stay canonical in IndexedDB on the user's device. A PostgreSQL 18 database on the Sva server holds only what must be shared or delivered: accounts, care links and invites, emergency contacts, consent events, consented shared summaries, Telegram links, the notification outbox, blood donor opt-ins and requests, and the audit log. This keeps the privacy story honest and the DPDP surface small, while unlocking caregivers, SOS and bots. Source: `docs/research/data-auth.md`.

## Decisions that prevent later migrations

- **One person id everywhere**: the server `subjects.id` equals the local `profiles.id`. Never mint a second id for a person's profile.
- **Sync-ready conventions in IndexedDB now**: new rows use UUIDv7; mutable rows carry `createdAt`, `updatedAt`, `rev`, `deviceId`; `deletedAt` is reserved; one `stamp()` helper in `apps/web/lib/db/idb.ts` writes them. Reads accept the new optional fields one release before writes require them.
- **Future sync is an end-to-end encrypted change log** per subject (the server stores ciphertext), not a plaintext sync engine. Nothing is built for it in 1.0.
- **Drizzle ORM** in `packages/db` is the single schema owner. Migrations are generated SQL committed to git, applied by a one-shot migrate step, expand-then-contract only.
- **Hosting**: Azure Database for PostgreSQL Flexible Server B1ms if the student offer allows it in the region (free for 12 months, saves VM RAM); otherwise a `postgres:18` container in Compose. Only `DATABASE_URL` differs.

## Considered options

- **Server-canonical records (Postgres holds health data)**: rejected, larger DPDP exposure, breaks the offline and privacy promise.
- **PowerSync, ElectricSQL, Zero, Dexie Cloud**: rejected for now; each needs a store rewrite or server-readable records.
- **SQLite on the server**: rejected; concurrent bot, outbox and API writers plus RLS make Postgres the safer default and moving later is painful.
- **Prisma, SQLAlchemy**: rejected; Better Auth and the UI are TypeScript and Drizzle keeps SQL visible.
