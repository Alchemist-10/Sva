# apps/web/AGENTS.md

Next.js App Router client for Sva. Root `AGENTS.md` (sections 3, 4, 6.2), `SPEC.md` and `DESIGN.md` apply. Wire types come from `@sva/contracts` (`contracts/ts`, installed as a copied `file:` dependency because `.npmrc` sets `install-links=true`).

## Boundaries

- The browser only calls same-origin `/api/*`. Route handlers call `proxyJson` in `lib/proxy.ts` with a fixed upstream path and a contract schema. Never build an upstream URL from user input, never expose `API_INTERNAL_URL` (no `NEXT_PUBLIC_*` for it), and never pass upstream error text to the client.
- POST routes (#8, #9) must use `readBoundedBody` (same-origin, byte cap, binary-safe) before forwarding.
- Status shown to the user comes from the real `/api/health` result. Do not show "ready", "local processing" or voice actions as available unless the contract says so.
- Styling: tokens in `app/globals.css` from `DESIGN.md` §4. No remote fonts, CDNs, gradients or template dashboards. System font stack only.
- No health data in `localStorage`, URLs, titles or logs. Domain persistence (IndexedDB) belongs to `lib/db` (see `lib/db/AGENTS.md`) and `lib/domain` when that lands.
- Profiles: `components/ProfileProvider.tsx` owns the repository and the `SessionManager`. Read them with `useProfiles()`; do not open the database again in components.
- Speech output: `/api/speak` validates `SpeakRequest`, forwards via `lib/voice/speakProxy.ts`, and returns only `audio/wav` or a contract `ErrorEnvelope`. In the browser use `SpeechPlayer` (`lib/voice/player.ts`): call `speak` only from a user action (no auto-play), pass the session signal, and keep the spoken text visible as the caption. Fixed phrases (the welcome) live in `lib/voice/phrases.json` and are pre-rendered with Meta MMS-TTS into `public/audio/ayu/` by `scripts/render_phrases.sh` (Docker, pinned model revisions, reproducible). After editing a phrase, re-render; `tests/phrases.test.ts` fails if text and audio drift. The player uses the pre-rendered file when the text matches exactly and falls back to eSpeak via `/api/speak` otherwise. MMS audio is CC-BY-NC-4.0: keep the attribution line visible (`MMS_ATTRIBUTION`) and see `public/audio/ayu/LICENSES.md`.
- Consultation transcripts (`/consultation`, `lib/consultation/`, `components/consultation/`): revision 1 is the original source and is never changed; edits append a revision through `DraftStore.addRevision` with the expected revision (stale edits fail). Label the source honestly (`manual`, `fixture`); never pre-label speakers or invent timings. Render transcript text as plain text only (no `dangerouslySetInnerHTML`, no Markdown). Demo fixtures mirror `fixtures/audio/corpus.json` (test enforced).
- Care Receipt (`components/receipt/`, `lib/plan/`): manual medication values are `origin: user_edit` and every present value needs evidence selected from the current revision. Verification needs a method (never preselected) and a separate check for every critical field, including ones shown as `Not specified`; any change to values, evidence or revision clears the checks. Show contract failures through `explain()` in plain language.
- Follow-ups (`components/receipt/FollowUpReceipt.tsx`, `lib/plan/followup.ts`, `/appointments`): relative intervals (days, weeks) count calendar days from the consultation date in the profile time zone and the resolved date is shown before confirming. Never invent a time or facility; show `Follow-up reminder` and `Booking not confirmed`.
- Measurement tasks (`components/receipt/MeasurementReceipt.tsx`, `lib/plan/measurement.ts`): keep the doctor's wording for metric and timing; show `No unit or target given` instead of filling them in.
- Notes (`components/receipt/NoteReceipt.tsx`, `lib/plan/note.ts`): the note text is the exact selected quote (never paraphrased, 200 characters max), the kind is chosen by the user (none preselected) and provenance shows revision and speaker. Notes are kept for review only and must never change the care plan, schedule a medicine or record a dose; Today shows only a count.
- Today's doses (`components/TodayDoses.tsx`): upcoming before the time, due for 2 hours, then `Not reported` (never "missed"). Meal-relative doses use a reminder time the user chooses (defaults: breakfast 09:30, lunch 13:30, dinner 20:30, food 09:30), always labeled as a reminder, never as the prescribed time. Recompute on open, `visibilitychange`/focus and a 30 s foreground timer only; no closed-app alarms.
- Adherence reports (#22, `lib/plan/report.ts`, `TodayDoses`): `resolveReport` maps a `{ medicine, slot }` request to exactly one of today's occurrences or returns `none`/`many` so the caller asks a targeted question; medicine names match the exact source name case-insensitively, never translated, and slot hints match only the stored slot or its meal. Before writing, preview the active profile, medicine, strength, dose, slot and date with `I took it`/`I skipped it` (neither preselected); Cancel writes nothing. Label results `Self-reported`; never say "missed", imply nonadherence or give catch-up or double-dose advice.
- Measurements (#24, `components/RecordMeasurement.tsx`, `lib/plan/observation.ts`): a unit is required (list or Other, typed exactly) and is never converted, inferred or substituted; a value with unit text in it (`130 mg`), a comma decimal or a non-finite number gets a clarifying question instead. Two numbers (`120/80`) only with mmHg. Preview shows the profile and the exact entry before `Save`; results are labeled `Self-reported` with no interpretation, targets or "high/normal".
- Export (`components/ExportProfile.tsx`, `lib/db/export.ts`): preview the active profile and per-type counts before `Download JSON`; the preview is tied to the session, so switching profile closes it. Say what is excluded (other profiles, transcripts not kept, audio) and that the file is outside the app once downloaded.
- Session invalidation (`lib/session/session.ts`): any voice, transcription, review or Ayu work takes `useSession()` (or `session.current()`), passes `session.signal` to `fetch`/`MediaRecorder` teardown, and wraps async results in `session.guard(s, work)` or checks `isCurrent(s)` before applying them. Switching or clearing the profile aborts the old signal, so results from another profile are dropped, never shown or saved.
- Keep `eslint-config-next` rules passing; `react-hooks/set-state-in-effect` is enforced, so set state in promise callbacks or event handlers, not synchronously in effects.

## Commands

```sh
cd apps/web
npm ci                       # .npmrc: install-links (contracts copy), legacy-peer-deps
npm run lint && npm run typecheck && npm test && npm run build
API_INTERNAL_URL=http://127.0.0.1:8000 npm run dev   # backend running locally
```

Docker builds from the repository root: `docker build -f apps/web/Dockerfile .`. After editing `contracts/ts`, rerun `npm install` here so the copied package and lockfile refresh.
