# apps/server

The Sva account server: one Node 24 Hono process serving `/api/v1/*` (and `/api/auth/*` once auth lands). It owns accounts, sharing, delivery and audit. It never stores health records beyond the consented shared summary and never calls an LLM (ADR 0004, ADR 0007).

## Boundaries

- Imports `@sva/db` (schema, `createDb`, `newId`) and `@sva/contracts` (wire schemas). Never imported by `apps/web` or `backend`.
- Schema changes go in `packages/db`, never here.
- Every route validates input with `contracts/ts` schemas, sets `Cache-Control: no-store` (the app middleware does this for `/api/*`) and, once auth exists, checks `can()`.

## Shared helpers (reuse, do not reinvent)

| Helper | File | Use |
| --- | --- | --- |
| `getEnv()` / `loadEnv(raw)` | `src/env.ts` | Validated config. Production refuses to boot without `BETTER_AUTH_SECRET`; `SVA_KEYLESS_DEV=true` (localhost only) makes an ephemeral one. |
| `initDb` / `getDb` / `closeDb` | `src/db.ts` | The one Drizzle client per process. Routes receive it through `AppDeps`. |
| `AppError(code, message, opts)` | `src/errors.ts` | Throw from routes; `onError` turns it into the `ErrorEnvelope` with the mapped status. Unknown errors become a generic `INTERNAL_ERROR` and never expose their message. |
| `rateLimit({ keyPrefix, max, windowMs, keyFn? })` | `src/ratelimit.ts` | In-memory fixed window per process; 429 `RATE_LIMITED` with `Retry-After`. |
| `logger`, `createLogger(sink, level)`, `ipHash` | `src/log.ts` | One-line JSON. Keys matching `authorization|cookie|token|secret|password|email|phone|body|text|transcript|payload|notes|medicine` are redacted at any depth. Store `ipHash(ip, secret)`, never a raw IP. |
| `mountRoutes(app, deps)` | `src/routes/index.ts` | Append one `app.route(...)` line per feature. |

`requestId` is a UUIDv4 from `crypto.randomUUID()` (the `ErrorEnvelope` contract requires v4); database ids use `newId()` (v7). Log `method` and `path` only, never query strings, headers or bodies.

## Error codes

Speech codes come from `contracts/ts` `ErrorCode`; server codes (`UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INVITE_EXPIRED`, `INVITE_USED`, `LINK_REVOKED`, `CHANNEL_NOT_LINKED`, `REQUEST_EXPIRED`) are added in `src/errors.ts` until the shared contract includes them. Status map: `APP_ERROR_STATUS`.

## Tests

- `tests/*.test.ts` with vitest. Pure units use injected clocks (`RateLimiter({ now })`) and log sinks (`createLogger((l) => lines.push(l))`).
- `tests/helpers/app.ts` `testApp(url)` builds the app with a captured log. `DEAD_DB_URL` points at a closed port for failure paths.
- Tests needing Postgres are skipped without `DATABASE_URL`. Start one as in `packages/db/AGENTS.md`.

## Commands

```sh
npm ci && npm run lint && npm run typecheck && npm test
npm run dev                      # tsx watch, needs DATABASE_URL and a secret or SVA_KEYLESS_DEV=true
docker build -f apps/server/Dockerfile -t sva-server:dev .   # from the repo root
```

## Traps

- `@sva/db` and `@sva/contracts` ship `.ts` entrypoints; Node refuses to strip types inside `node_modules`, so the server runs through `tsx` (`node --import tsx src/index.ts`) with `TSX_DISABLE_CACHE=1` in Docker.
- `install-links=true` copies the `file:` packages; after changing `packages/db` or `contracts/ts`, rerun `npm install` here.
- Typechecking compiles the copied `@sva/db` sources, so `@types/pg` is a dev dependency here too.
- `contracts/ts` is not written for `noUncheckedIndexedAccess`; do not enable it here.
