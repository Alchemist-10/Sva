---
status: accepted
date: 2026-12-10
---

# Static UI behind Caddy, a Node account server, and a stateless FastAPI speech service

The runtime has three application processes and no Next.js server. Caddy serves the static UI export and routes `/api/auth/*` and `/api/v1/*` (accounts, care circle, SOS, notifications, donors, admin) to `apps/server`, and every other `/api/*` path (transcribe, speak, extract, intent, health, capabilities, question-matches) to the FastAPI `api` service with the path it has today. `apps/server` is one Node process (Hono, Better Auth, Drizzle) that also runs the outbox worker and the Telegram bot (long polling in development, webhook in production). FastAPI stays stateless: no database, no accounts, no persistence.

## Considered options

- **Account API in Next route handlers**: rejected, route handlers cannot exist in a static export (ADR 0002), and a Next server costs about 200 MB on a 4 GiB VM.
- **Accounts in FastAPI**: rejected, Better Auth and Drizzle are TypeScript; we would self-roll auth.
- **Separate bot and worker containers**: rejected for now; one Node process is enough at showcase scale. Split later if load requires it.

## Consequences

- The Next route-handler proxy (`apps/web/app/api/*`, `lib/proxy.ts`) is deleted. Its checks (body caps, content types, error mapping) move to Caddy limits and FastAPI, which already validates with the shared contracts.
- `packages/db` (Drizzle schema) and `contracts/ts` are imported by `apps/server`. The UI imports `contracts/ts` only, never `packages/db`.
- Local development runs `caddy` too (or the Next dev server's rewrites in development only), so paths match production.
