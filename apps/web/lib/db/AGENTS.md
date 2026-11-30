# apps/web/lib/db/AGENTS.md

Local IndexedDB persistence. Local records are canonical (SPEC ADR-005); there is no server copy.

- `idb.ts`: database `sva`, version `DB_VERSION`. Add stores only inside `upgrade`, bump the version, and never delete or rewrite user data there. `transact` resolves after the transaction commits; use it for every read and write so a rolled-back write is never reported as saved.
- `profiles.ts`: synthetic profiles only (`synthetic: true` is a literal). Every row is validated with zod on read and write; invalid rows are skipped on read, never "repaired". Locale comes from the shared contract `Locale`; timezone must be a real IANA name (abbreviations like `IST` are rejected).
- The active profile id lives in the `meta` store. `setActive` checks the profile exists in the same transaction.
- Demo profiles are created only by an explicit user action (`seedDemo`) with fixed ids, so it is idempotent.
- `consultations.ts` (v2, #10): `consultations`, `transcriptRevisions` (key `[consultationId, revision]`, add-only: never `put` over an existing revision) and `consents` (scope `retain`). A draft is stored here only when the user ticked the retention choice; otherwise use `MemoryDraftStore` (`lib/consultation/memoryStore.ts`), same `DraftStore` interface, nothing written to storage. Every read and write takes the profile id and rejects drafts of another profile. `discard` removes the draft, all revisions and its consent in one transaction.
- `plans.ts` (v3, #12): `candidates` (key `proposal.id`) and `medicationPlans` (id `<candidateId>:v<version>`, so a repeated confirmation finds the existing plan and writes nothing). `applyMedication` is the only writer: one transaction re-validates the active profile, candidate version, transcript revision (stored one for retained drafts), evidence and doctor attribution (`ConsultationReview`) and the verification rules (`CandidateRecord`), then marks the candidate `applied` and adds the plan. Never write plans from anywhere else.
- Plan provenance keeps only the exact evidence quotes for its own fields plus `transcriptRetained`. This follows the proposal on #6 and must be updated if the lead decides differently there.
- Records are not encrypted at rest. The UI says so; do not claim otherwise.
- Tests use `fake-indexeddb` with a fresh `IDBFactory` per test; reopening a database on the same factory simulates a reload.
