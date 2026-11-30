# apps/web/lib/db/AGENTS.md

Local IndexedDB persistence. Local records are canonical (SPEC ADR-005); there is no server copy.

- `idb.ts`: database `sva`, version `DB_VERSION`. Add stores only inside `upgrade`, bump the version, and never delete or rewrite user data there. `transact` resolves after the transaction commits; use it for every read and write so a rolled-back write is never reported as saved.
- `profiles.ts`: synthetic profiles only (`synthetic: true` is a literal). Every row is validated with zod on read and write; invalid rows are skipped on read, never "repaired". Locale comes from the shared contract `Locale`; timezone must be a real IANA name (abbreviations like `IST` are rejected).
- The active profile id lives in the `meta` store. `setActive` checks the profile exists in the same transaction.
- Demo profiles are created only by an explicit user action (`seedDemo`) with fixed ids, so it is idempotent.
- Records are not encrypted at rest. The UI says so; do not claim otherwise.
- Tests use `fake-indexeddb` with a fresh `IDBFactory` per test; reopening a database on the same factory simulates a reload.
