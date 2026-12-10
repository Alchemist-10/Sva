# Release gate (#33)

Integrated safety, privacy and accessibility checks across the merged features. Automated rows were run on 30 Nov 2026 on branch `issue/33-release-gate` (base `origin/main` 6cc5499, then merged with `origin/main` 03b6184 which brings #28), Linux, Node 22, Python 3.12. Browser rows were run the same day in Chrome on Linux against production builds of main 6cc5499 (layout, keyboard, storage, network) and 03b6184 (deletion), with the local API container.

Commands (exact):

```sh
cd apps/web
npx tsc --noEmit -p .
npm run -s lint
npm run -s build
npx vitest run                     # 32 files, 417 tests passed (after the build, so the built-client scan ran)
npx vitest run tests/release-gate.test.ts tests/privacy-gate.test.ts tests/a11y-gate.test.ts
cd ../../backend
python -m pytest -q                # 182 passed, 3 skipped (real eSpeak tests skip without espeak-ng)
python -m pytest -q tests/test_privacy_logs.py
```

`tests/privacy-gate.test.ts` "built client" is skipped when `apps/web/.next` does not exist, so run it after `npm run build`.

## Safety invariants (`apps/web/tests/release-gate.test.ts`)

One world is seeded through the real repositories for two demo profiles: retained consultations (drafts, revisions, consents), applied medication plans, a follow-up, a measurement task, a kept note, a reminder preference, a dose report, a snooze, an observation and a symptom. Every scenario ends with a comparison of every store (including `meta`) against a snapshot.

| Invariant | Test (describe > it) | Result | Gaps |
| --- | --- | --- | --- |
| World covers every store, export holds no other profile's rows | seeded two-profile world > holds one row of every persisted record type | pass | |
| Wrong-profile writes refused (A active, B's data or B claimed) for apply medication, correct, follow-up, measurement task, note, report, snooze, observation, symptom, reminder, revision, discard | wrong-profile writes > every write path refuses data of the other profile | pass | |
| After a switch to B, every prepared A write is refused by `SessionManager.commit` (write never called) and by the repository re-check (including reminder, consultation create, revision and discard since #71) | wrong-profile writes > after a switch to B ... | pass | Gap 2 closed (#71) |
| Late transcribe, extract, intent and speak replies after a switch are dropped (fetch ignores abort, so only session checks act) | late responses > transcribe, extract, intent and speak ... | pass | |
| Ambiguous evidence never pre-fills; stale-revision evidence is dropped; a forced verified record with an ambiguous field is refused | ambiguous evidence > never pre-fills ... | pass | |
| Retries idempotent: same apply (medication, follow-up, task, note), same dose report (stored `taken` kept), same observation and symptom id, same correction; old version cannot be re-applied; same revision base twice conflicts | retries are idempotent > repeating a confirmed write ... | pass | |
| Unsupported, dose-change and injection commands never write (every case in `backend/tests/intent_cases.json` plus 7 injections, online and offline, through `askAyu`, `loadRecords`, `answer`; IndexedDB add/put/delete/clear spied) | unsupported and injected commands > Ask Ayu over every intent case ... | pass | |
| Failed transactions roll back: a store write throws after earlier writes in the same transaction (apply, correction, follow-up, note, observation, revision, dose report); database equals the snapshot, then the same call succeeds | failed transactions roll back > apply, correction, revision and dose report ... | pass | |
| Record deletion (profile delete, consultation delete, reset) removes linked data and nothing else | Browser, production build of 03b6184 with an IndexedDB scan before and after; unit tests in `tests/deletion.test.ts` (#28) | pass: Cancel wrote nothing; after deleting Arjun no store held an Arjun reference and Meera's rows were identical; a kept consultation lost its transcript, 2 revisions and consent while the verified plan kept its quote; Reset left only the two seeded profiles | |

## Privacy

| Check | What was run | Result | Gaps |
| --- | --- | --- | --- |
| Backend logs and stdout/stderr carry no health text or audio | `backend/tests/test_privacy_logs.py`: all loggers at DEBUG, `caplog` plus `capfd` (includes eSpeak subprocess output); sentinel text and a marked WAV through `/v1/transcribe` (fake Whisper model), `/v1/extract`, `/v1/intent`, `/v1/speak` (fake eSpeak); failure paths put the sentinel into provider exceptions and stderr | pass (4 tests, including a self-check that the leak scan sees a planted log line) | Uvicorn access log is off by `--no-access-log` in `backend/Dockerfile`; TestClient does not exercise uvicorn itself |
| Backend replies are `Cache-Control: no-store` on success and failure | same file, plus `/livez`, `/health`, `/v1/capabilities` | pass | |
| Every web `/api/*` route answers no-store | `privacy-gate.test.ts` enumerates `app/api/*/route.ts` (a route without a case fails); each route on success, upstream down, non-contract upstream reply and bad request | pass (7 routes) | |
| Edge headers (`apps/web/Caddyfile` interim, #105 final): `/api` no-store, nosniff, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy` | No automated check reads the edge config yet; `privacy-gate.test.ts` covers the `/api` no-store answers, not the headers | not verified by this gate | Headers moved from `next.config.ts` to the edge with the static export |
| Service worker never handles `/api` | `privacy-gate.test.ts` runs `public/sw.js` and dispatches GET, POST, query and navigation requests for every enumerated route; no `respondWith`, no cache open, no fetch | pass | |
| No localStorage, sessionStorage, cookies, console logging or Cache Storage writes in client code | `privacy-gate.test.ts` line scan of `app`, `components`, `lib` (allowlist empty) | pass (0 hits) | Static scan; runtime inspection below |
| Browser calls the API through `apiUrl()` (same-origin by default); the only public env is `NEXT_PUBLIC_SVA_API_ORIGIN` (build-time, no secret); no beacons or sockets | `privacy-gate.test.ts` | pass | |
| No third-party host in the built client | `privacy-gate.test.ts` scans `.next/static` and prerendered HTML after the build: no absolute `src`/`href`, CSS `url()`/`@import` or `fetch("http...")`; every other host string is allowlisted with a reason (w3.org namespaces, nextjs.org and react.dev error links, core-js license and URL feature tests, zod JSON Schema ids) | pass | |
| Runtime network requests (no external request in keyless mode) | Browser: resource timing after Today, a typed Ask Ayu question and spoken reply | pass: only `localhost:3777`; API calls `/api/health`, `/api/intent`, `/api/speak`; the only query strings are Next.js `_rsc` prefetch keys with no data | |
| IndexedDB, Cache Storage, localStorage inspection in DevTools | Browser: `caches.keys()` and entries, `localStorage`, IndexedDB store counts | pass: one cache `sva-public-shell-v1-*` with 13 entries (`/_next/static/*` and the `/` shell), no `/api/*`; localStorage empty; records only in IndexedDB. sessionStorage and cookie values could not be read by the test tool; the static scan above covers writes | |
| Server logs during a real API run | `docker logs` of the API container after a typed consultation, Suggest, Ask Ayu and spoken replies | pass: the whole log is the 4 Uvicorn startup lines; no access log, no request text | Checked on the API image with the source mounted, not a full Compose run |

## Accessibility

| Check | What was run | Result | Gaps |
| --- | --- | --- | --- |
| Every input, select and textarea has a label (`htmlFor` match, wrapping label, `aria-label` or `aria-labelledby`) | `a11y-gate.test.ts` (TypeScript compiler AST over every `.tsx` in `app` and `components`) | pass | Static: cannot see labels built from a dynamic id that never renders |
| Every button has text or `aria-label` | same | pass | |
| Every audio path renders a caption, no autoplay | same; audio paths found: `AyuWelcome`, `AskAyu`, `ReadAloud` | pass | Checks a caption element exists, not that it equals the spoken words (that is in `readback.test.ts` and the `answer` design) |
| `lang` on Malayalam and Hindi text | same: literal script text, locale-name lookups and maps, transcript quotes and paragraphs, consultation textareas | fail, fixed, pass | Fixed 4 places (below). Gap 3 |
| Document language | `app/layout.tsx` has `lang="en-IN"` | pass | |
| Keyboard flow and focus order | Browser: 20 real Tab presses on Today with a `focusin` log | pass: every control reachable in visual order, each showed `:focus-visible` with an outline, no positive `tabindex` | |
| Skip link (#70) | `a11y-gate.test.ts`: first focusable element of `AppShell` is `a.skip-link[href="#main"]`, `main#main` has `tabIndex={-1}`, CSS hides it off screen until `:focus`. Browser (headless Chrome over CDP, production build): first Tab, Enter, Tab | pass: first Tab focuses `Skip to main content`, fully on screen; Enter moves focus to `main`; the next Tab lands on the first control in `main` | |
| Focus restoration after dialogs and sheets (#70) | `focus-return.test.ts` (helper `lib/a11y/focusReturn.ts`); `a11y-gate.test.ts` checks every `role="dialog"` file and both inline previews call `useReturnFocus` and every other sheet is the shared `Sheet`. Browser (same CDP run): Ask Ayu (Escape), measurement sheet (Escape), symptom sheet (Close button), consent sheet (`Not now`), Export and Delete previews (`Cancel`) | pass: focus returned to `Talk to Ayu`, `Add`, `Add`, `Start recording`, `Export this profile`, `Delete this profile's data` | Report and snooze dose sheets use the same `Sheet`, not driven in the browser (no applied plan in the run). If the opener is gone or disabled, focus goes to `main`. Ask Ayu and the consent sheet do not move focus into themselves on open or trap Tab (not in #70) |
| 360 px and 320 px layout, no horizontal scroll | Browser: `/`, `/consultation`, `/appointments`, `/summary` at 360 and 320 px; scroll width and elements past the right edge | pass: no overflow or clipped text. Small targets are inline text links and 20 px radios inside full-width labels | |
| 200% zoom | Browser: root font size 200% at 360 px on the same pages (320 px also equals 400% of a 1280 px window) | pass: no overflow or clipped text | Emulated with font size, not the browser zoom control |
| Indic rendering (Malayalam and Hindi glyphs, line breaks) | Browser on Meera (`lang=ml-IN`): `lang` on each Indic text node, canvas shaping widths | pass: every Indic node has `lang`; conjuncts shaped (Malayalam 246 vs 303 unshaped, Hindi 129 vs 199) | No screenshots: Chrome capture timed out |
| Bundled Indic fonts (#70) | `offline-shell.test.ts`: the `@font-face` URLs equal the worker's `FONTS`, the files exist, the shell caches them. Browser: `document.fonts.load` for each family under the CSP | pass: both woff2 load from `/fonts/` (48,876 and 88,716 bytes), Latin text matches no bundled face (`unicode-range`), a device with Noto installed fetched neither on its own; the installed worker's shell holds both fonts | Sources and SHA-256 in `apps/web/public/fonts/README.md` |
| Content-Security-Policy in the browser (#70) | Headless Chrome over CDP against `next start` (production build) with the API container: a `securitypolicyviolation` listener on every document plus the Log domain, over all 8 pages, demo profiles, a typed Ask Ayu question with its spoken reply (`/api/intent`, `/api/speak`, blob audio), measurement and symptom sheets, consent sheet, demo transcript, Export and Delete previews, the service worker install | pass: 0 violations. Only console errors: `/favicon.ico` 404 (no favicon, unrelated) | First run found 14 `script-src eval` reports from zod's `new Function` probe; fixed with `lib/zodConfig.ts` (`jitless`), imported first by the client roots |
| Printed pre-visit summary (#70) | Same run: `Page.printToPDF` with `preferCSSPageSize` on `/summary` | pass: page MediaBox 595 x 842 pt (A4) from the `@page` rule | |
| Captions visible while audio plays | Browser: Read aloud on a typed transcript (#18) | pass: the caption shown during playback equals the text sent to `/api/speak` | |

## App fixes made

- The language name `മലയാളം` / `हिन्दी` was rendered without `lang` in four places: `components/consultation/ConsultationWorkspace.tsx` (draft list), `NewTranscriptForm.tsx` (language options), `RecordConsultation.tsx` (consent text), `TranscriptEditor.tsx` (draft header). Each now has `lang` from the existing `LANG` map. No logic change.

## Gaps (not fixed)

1. Closed in #70. `next.config.ts` sets `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'` on every route (`'unsafe-eval'` added only in `next dev`). Scripts use `'unsafe-inline'`, not a nonce: Next.js nonces need every page rendered per request, which sends `Cache-Control: private, no-store` HTML that the service worker refuses to cache as the offline shell, and the Space's static export cannot add a nonce at all. No third-party host is allowed. The Space (`app.py`, static export) does not get these headers (`docs/deploy-hf.md`).
2. Closed by #71. `DoseRepository.setReminder` and `ConsultationRepository.create`, `addRevision`, `discard` checked that the record belongs to the given profile but not that this profile is still the active one, so a consultation create that settled after a switch could still store A's draft under A while B was active. Each now adds `meta` to its readwrite transaction and refuses with "profile is not the active profile" (`isActive`, as in #26); `tests/profile-switch.test.ts` (delayed write per path) and this gate's switch test cover it.
3. Free text the user types outside the transcript (symptom wording in `RecordSymptom`, the question echo in `AskAyu`) has no `lang` because its language is not known; screen readers use the document language `en-IN`.
4. Closed in #70. `@page` moved out of `@media print` to the top level (it only applies when printing). On 30 Nov 2026 neither a clean `next build` nor `next dev` of the old CSS printed the warning on this machine, and the old built CSS kept the nested rule; after the change the build has no warnings, the built CSS has a top-level `@page{size:A4;margin:16mm}` and the printed summary is A4.
5. Closed in #70: `Skip to main content` is the first focusable element and moves focus to `main`.
6. Closed in #70: Noto Sans Malayalam 2.104 and Noto Sans Devanagari 2.007 (OFL) are bundled as woff2 fallbacks after the installed fonts, limited to each script, and kept in the offline shell.
