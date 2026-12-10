# Learnings

Things the team found out the hard way. Each entry: what happened, what to do instead. Newest first within each section. Add an entry when a ticket teaches something a future agent would otherwise rediscover; keep it to 2-4 lines and link the issue or PR.

## Process and agents

- **2026-12-10: Stateless agents need the ticket, not the repo history.** Free or smaller models skip long protocols and re-derive context badly. Tickets now carry their own context, file ownership, commands and acceptance checks (see `AGENTS.md` "Picking up a ticket cold"). Keep root instructions short; put detail in the ticket and the closest nested `AGENTS.md`.
- **2026-12-10: A 30-step claim protocol was not followed under deadline.** The hackathon `AGENTS.md` section 5 asked for sync loops every 10 minutes. Replaced by: assign, one comment, branch, PR. GitHub's native blocked-by links carry ordering.
- **2026-11-30: Native-speaker review is a real dependency.** Malayalam and Hindi wording waited on one reviewer (@nidheerakesh). Tickets that add user-visible ml/hi strings must say "needs native review" in the PR and not block merge on it; strings ship marked `reviewed: false` in the catalog.

## Voice and models

- **2026-12-10: Float `tessdata_best` crashes tesseract.js 7.** `tesseract.js-core` 7.0.0 aborts with `missing function: DotProductSSE` on float models. Use `tessdata_fast` or the integer `4.0.0_best_int` files from `@tesseract.js-data/<lang>` (#164).
- **2026-12-10: Tesseract with `mal` or `hin` alone drops Latin drug names.** Key-token recall on ml/hi pages more than doubles with `eng+mal` / `eng+hin`. Always load `eng` alongside the script language (#164).
- **2026-11-30: faster-whisper's default temperature fallback samples.** Identical requests gave different transcripts. Pin `temperature=0.0`, `beam_size=1`, `condition_on_previous_text=False` and a token budget scaled to clip length (`backend/app/providers/whisper.py`).
- **2026-11-30: Whisper base is weak for Malayalam and Hindi.** AI4Bharat IndicConformer ONNX int8 returns native script and is used for `ml-IN` and `hi-IN`; Whisper stays for English and auto-detect (`docs/stt-model-bench.md`).
- **2026-11-30: Synthetic eSpeak clips are bad test input.** Synthetic MMS-TTS clips transcribed well; eSpeak clips did not. Use human or high-quality TTS clips for STT tests and label their origin.
- **2026-11-30: eSpeak NG is intelligible but robotic.** It is the keyless fallback, not the showcase voice. See `docs/research/voice-pipeline.md`.

## Server and database

- **2026-12-10: The Better Auth CLI moved to the `auth` package.** `@better-auth/cli` is deprecated and stuck at 1.4; use `npx -y auth@<better-auth version> generate --config ... --output ... -y` (#106).
- **2026-12-10: Integration tests should not assume port 5432 is free.** Other local stacks often hold it; run the test container on another host port and point `DATABASE_URL` at it (#106).

- **2026-12-10: Generic erasure must not match foreign ids.** `telegram_links.telegram_user_id` is a bigint Telegram id; a `WHERE col = <sva user id>` sweep failed with a bigint cast error and returned 500 on `DELETE /api/v1/me`. Skip such columns explicitly (#108).
- **2026-12-10: OTP sends are capped at 5 per client in tests too.** `signInTestUser` has no forwarded IP, so a test file signing in more than 5 users gets 429. Build a second `createApp` with its own `createAuth` over the same database for the extra users (#146).

## Web app

- **2026-11-30: This is not the Next.js in model training data.** Next 16 changed APIs. Read `apps/web/node_modules/next/dist/docs/` for the relevant guide before writing Next code.
- **2026-11-30: `react-hooks/set-state-in-effect` is enforced.** Set state in event handlers or promise callbacks, not synchronously in effects.
- **2026-11-30: CSP blocks `eval`.** Zod runs `jitless` (`lib/zodConfig.ts`, imported first). New browser code must not need `eval`, `new Function` or a third-party origin.
- **2026-11-30: npm 10/11 crash (`reading 'edgesOut'`) on vitest 4 optional peers.** `contracts/ts/.npmrc` sets `legacy-peer-deps=true`. Do not remove it without re-testing `npm ci`.
- **2026-11-30: `@sva/contracts` is a copied `file:` dependency.** After editing `contracts/ts`, rerun `npm install` in `apps/web` so the copy and lockfile refresh.
- **2026-11-30: Stale async results are the main source of cross-profile bugs.** Every async voice/review path goes through `lib/session/session.ts` (`guard`, `commit`, abort signal). Keep this for every new feature, including server calls.
- **2026-12-10: `db.execute<T>()` needs a `type`, not an `interface`.** Drizzle constrains `T` to `Record<string, unknown>`; an interface has no index signature and fails typecheck, a type alias passes. Alias raw-SQL columns to camelCase in `RETURNING` because `execute` skips Drizzle's mapping.
- **2026-12-10: RLS tests must drop superuser.** The test connection `sva` is a superuser and bypasses RLS even with `FORCE`. Use `SET LOCAL ROLE sva_app` inside a transaction (and roll it back), and set `app.user_id` with `set_config(..., true)`. Roles are cluster-wide, so the role-creating migration must tolerate a concurrent create from another test database.
- **2026-12-10: Better Auth lowercases emails.** Test sign-in helpers that look up the captured OTP by a mixed-case email find nothing; use lowercase test emails.
- **2026-12-10: Machine-drafted ml/hi strings ship `reviewed: false`.** They stay drafts until the human review in #137 sets the flag; `check:i18n` only requires the flag to be a boolean, so it will not catch an unreviewed string.
- **2026-12-10: Pure modules take `t: TFunction = createT("en-IN")`.** English output and existing tests stay unchanged with no caller change. Logic keys (enum values, ids, status codes) never pass through `t()`; only display text does.

## Hosting

- **2026-12-10: A static export plus no proxy moves security to the edge.** Next cannot set headers, body caps or error envelopes for `/api` once the UI is `output: "export"` (ADR 0002). Caddy (#105) owns them, so a request that skips the edge skips them too.
- **2026-12-10: Callers validate replies themselves.** With no Next route in between, nothing on the server checks the speech API's reply. Every browser caller parses the reply with the contract schema (`@sva/contracts`) before using it.
- **2026-11-30: Hugging Face Spaces sleep and need keepalive workflows.** The free Space needed a keepalive cron and a Gradio wrapper, and every hosting difference leaked into UI code (`isHostedDemo`). Sva 1.0 moves to one Azure VM with the same Compose file as local (ADR 0006).
- **2026-11-30: API image size is dominated by models.** 1.61 GB API image with Whisper base + IndicConformer ml/hi. Budget RAM and disk for every model added; the 4 GB VM is the hard ceiling.
- **2026-12-10: jsonb reorders object keys.** Comparing a stored jsonb value with the request body by `JSON.stringify` reports false changes; compare with keys sorted.
- **2026-12-10: The outbox worker polls every 5 s by default** (`startWorker` `intervalMs`), so an SOS alert lands about 5 to 10 s after the cancel window closes, not immediately. Not changed here (notify is #151's file).
- **2026-12-10: `sos_events.status` stays `pending` after delivery.** Nothing flips it to `sent` on worker delivery, and `sosActive` in the summary treats any `pending` event as active forever. Needs a follow-up in the worker or summary.

- **2026-12-10: Piper cold start is slow.** `piper-tts` 1.9.0: import `PiperVoice` from `piper_tts`, not `piper` (deprecated alias that warns). The first synthesis after start takes about 10 s on a laptop CPU (ONNX warm-up), close to the 15 s speak timeout; later ones take about 1 s. `synthesize_wav` writes into a `wave.Wave_write`, so wrap a `BytesIO`.

## On-device LLM eval

- **2026-12-10: Committed ml/hi extraction fixtures are Tier 0 output.** `extract-ml-hi.json` and `extract-followups.json` are regenerated from the rules, so any eval on them scores Tier 0 at 100% by construction. A model can only tie or lose there; add independently labelled cases before trusting a Tier 0 vs Tier 1 comparison.
- **2026-12-10: Ollama 0.30.8 cannot pull `gemma4:e2b`** (registry 412, newer client required). The tag is 3.5 GB of weights plus a 0.99 GB vision projector.
- **2026-12-10: Closing the `AudioContext` behind `createMediaElementSource` silences that element for good.** The element stays routed into the closed context, so never replay an `<audio>` after its `useAyuLevel` cleanup; create one element per chunk.
- **2026-12-10: `beforeinstallprompt` fires once at page load.** Capture it app-wide in `lib/platform/install.ts`, not in the component that shows the install button; a component mounted later misses the event.
- **2026-12-10: Account tokens live in their own IndexedDB database.** They sit in `sva-auth`, separate from `sva`, so health resets never sign out and account deletion never touches health records.

## Copy and wording gates

- **2026-12-10: Copy greps match code comments.** The #103 acceptance grep (`rg -i "open demo|this demo|..." apps/web/app apps/web/components`) also hits `//` comments, so `components/ProfileProvider.tsx` (line 131, "Open demo profiles") fails it even though no user sees it. Reword such comments in the ticket that owns the file, or exclude comments from the grep.
- **2026-12-10: `EXPORT_NOTICE` is asserted by tests.** `lib/db/export.ts` still says "Fictional demo data" and `tests/export.test.ts` asserts it, so copy tickets for the UI leave that string alone.

## Care circle and sharing

- **2026-12-10: The interim Caddy edge returns 503 for `/api/v1`.** Circle flows are tested with a stubbed `fetch` only until the account server sits behind the edge, so two-browser checks wait for that.
- **2026-12-10: `tests/a11y-gate.test.ts` pins the exact list of files that render `Sheet`.** A new sheet must be added to that list, or the gate does not cover it.
