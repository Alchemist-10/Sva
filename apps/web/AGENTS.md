# apps/web/AGENTS.md

Next.js App Router client for Sva. Root `AGENTS.md` (sections 3, 4, 6.2), `SPEC.md` and `DESIGN.md` apply. Wire types come from `@sva/contracts` (`contracts/ts`, installed as a copied `file:` dependency because `.npmrc` sets `install-links=true`).

## Boundaries

- The browser only calls same-origin `/api/*`. Route handlers call `proxyJson` in `lib/proxy.ts` with a fixed upstream path and a contract schema. Never build an upstream URL from user input, never expose `API_INTERNAL_URL` (no `NEXT_PUBLIC_*` for it), and never pass upstream error text to the client.
- POST routes added later (#8, #9) must use `readBoundedBody` (same-origin, byte cap, binary-safe) before forwarding.
- Status shown to the user comes from the real `/api/health` result. Do not show "ready", "local processing" or voice actions as available unless the contract says so.
- Styling: tokens in `app/globals.css` from `DESIGN.md` §4. No remote fonts, CDNs, gradients or template dashboards. System font stack only.
- No health data in `localStorage`, URLs, titles or logs. Domain persistence (IndexedDB) belongs to `lib/db` and `lib/domain` when those issues land.
- Keep `eslint-config-next` rules passing; `react-hooks/set-state-in-effect` is enforced, so set state in promise callbacks or event handlers, not synchronously in effects.

## Commands

```sh
cd apps/web
npm ci                       # .npmrc: install-links (contracts copy), legacy-peer-deps
npm run lint && npm run typecheck && npm test && npm run build
API_INTERNAL_URL=http://127.0.0.1:8000 npm run dev   # backend running locally
```

Docker builds from the repository root: `docker build -f apps/web/Dockerfile .`. After editing `contracts/ts`, rerun `npm install` here so the copied package and lockfile refresh.
