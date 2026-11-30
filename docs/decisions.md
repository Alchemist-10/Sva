# Decisions

Concise records of choices not fully fixed by `SPEC.md`. Newest last.

## 2026-11-30: Shared contracts v1.0 live in `contracts/` (#2)

- **Context:** web, speech and domain work must start in parallel against one wire format (SPEC §7) without the API and web packages sharing a lockfile owner.
- **Choice:** standalone `contracts/python` (Pydantic 2.14, strict) and `contracts/ts` (Zod 4.6), each with its own pinned manifest, both validated against one fixture set in `contracts/fixtures`. JSON Schema is generated from Pydantic and drift-checked by a test.
- **Notable rules:** all keys required and unknown keys rejected; clinical absence is explicit (`missing` / `ambiguous`, value `null`); evidence offsets and length limits count Unicode code points; dates and times use ASCII digits; speech providers cannot attribute speakers; a `verified` candidate must be clinician-attributed with every critical field individually attested. Medication strength may be `missing` when verified (not stated on the prescription) but never `ambiguous`.
- **Trade-off:** the validators duplicate a small amount of rule logic in two languages; the shared fixtures are the guard against divergence. The domain layer still owns state transitions, idempotency and commits.
- **Tooling:** `contracts/ts/.npmrc` sets `legacy-peer-deps=true` because npm 10 and 11 crash (`reading 'edgesOut'`) resolving vitest 4's optional browser peer set. No optional peer is used.
- **Consequence:** Docker build contexts must include `contracts/`; Next must transpile `@sva/contracts`.
