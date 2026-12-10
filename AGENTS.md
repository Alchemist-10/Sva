# AGENTS.md: Sva

Instructions for every coding agent and human contributor. Sva is a voice-first personal-health companion for Indian families; Ayu is its companion. This file tells you how to pick up a ticket cold and finish it without asking anyone. Keep it in your context for the whole task.

## 1. Documents, and when to read them

| Read | When |
| --- | --- |
| Your GitHub issue (body and comments) | Always first. It is your full task. |
| This file | Always. |
| The files listed under "Read first" in your issue | Always, before editing. Read nothing else unless a step needs it. |
| The closest `AGENTS.md` in each directory you edit (for example `apps/web/AGENTS.md`, `apps/web/lib/db/AGENTS.md`) | Before editing files under it. |
| `SPEC.md` section for your feature ID | When the issue cites it. |
| `DESIGN.md` | Any UI change. |
| `GLOSSARY.md` | When naming things or writing copy. Use its words. |
| `docs/adr/` | When your issue cites an ADR, or before changing anything an ADR decides. |
| `docs/learnings.md` | Skim once per session; it lists traps that cost the team hours. |

Do not explore the repository broadly. If the issue does not give you enough to finish, see section 4.

## 2. Picking up a ticket cold

1. **Find work.** List open, unassigned issues labelled `ready-for-agent` (or `ready-for-human` if you are a human doing a hands-on task):
   ```sh
   gh issue list --repo moneytosms/Sva --state open --label ready-for-agent --search "no:assignee" --limit 200 \
     --json number,title,milestone --jq '.[] | "\(.number)\t\(.milestone.title // "-")\t\(.title)"'
   ```
   An issue is takeable only if every issue in its "Blocked by" list (shown on the issue page under Relationships) is closed:
   ```sh
   gh api repos/moneytosms/Sva/issues/<n>/dependencies/blocked_by --jq '.[] | "\(.number) \(.state) \(.title)"'
   ```
   Prefer the lowest milestone, then the lowest ticket key (`M0-03` before `M0-07`). Skip issues with an open pull request linked.
2. **Claim it.** Assign yourself and comment once:
   ```sh
   gh issue edit <n> --repo moneytosms/Sva --add-assignee @me
   gh issue comment <n> --repo moneytosms/Sva --body "Claimed. Agent: <tool/model>. Branch: issue/<n>-<slug>."
   ```
   Then re-read the issue: if someone else is also assigned or claimed first, unassign yourself and pick another. Claim before writing any code, even for local-only or exploratory work, so no one else starts the same ticket.
3. **Branch from fresh main, and pull frequently.**
   ```sh
   git fetch origin && git switch -c issue/<n>-<slug> origin/main
   ```
   While you work (before big edits, before final verify, and right before merging), pull the latest `main` so you pick up teammates' and other agents' merged work early:
   ```sh
   git fetch origin && git merge origin/main
   ```
4. **Read first**, then implement only what the issue asks, only in the files it says you own (section 3).
5. **Verify.** Run every command in the issue's "Verify" section and the gate commands for each package you touched (section 6). All must pass. Do not delete or skip tests to pass.
6. **Record.** Add one line under `## [Unreleased]` in `CHANGELOG.md` (Added / Changed / Removed / Fixed). If you learned something a future agent would trip on, add a 2-4 line entry to `docs/learnings.md`. If you made a decision the issue left open, add an entry to `docs/decisions.md`. If you created a meaningful new directory, create or update its `AGENTS.md` (section 7).
7. **Merge to `main` (PR or direct).** Pull the latest `main` again (`git fetch origin && git merge origin/main`); if `origin/main` had new commits, resolve any conflicts and re-run the gate before landing. You have collaborator access and may land your own verified work either way:
   - **Via PR (recommended when bundled or large):**
     ```sh
     git push -u origin HEAD
     gh pr create --repo moneytosms/Sva --base main --title "<conventional title> (#<n>)" --body-file <file>
     gh pr merge --repo moneytosms/Sva --merge --delete-branch
     ```
     PR body: `Closes #<n>`, what changed (paths), the acceptance checklist from the issue with each item ticked or explained, the exact commands you ran with results, anything not done and why, screenshots for UI at 360 px.
   - **Direct merge to `main` (for clean, small verified tickets):**
     ```sh
     git switch main && git pull --ff-only origin main
     git merge --no-ff issue/<n>-<slug> -m "<conventional title> (#<n>)"
     git push origin main && git branch -d issue/<n>-<slug>
     ```
     Never push unverified work straight to `main` without running the verify and package gates first.
8. **Close and hand off.** If you merged directly without `Closes #<n>`, close the issue and record what landed:
   ```sh
   gh issue close <n> --repo moneytosms/Sva --comment "Done: merged to main (<commit or PR URL>). Verified: <commands>."
   ```
   Do not leave completed issues open (it blocks downstream tickets).

If you stop before finishing, push your branch and comment what is done, what is left, and the next step; then unassign yourself.

### 2.1 Claiming related tickets together

Some unblocked tickets work in the same files or a tightly coupled area (for example the care-circle API and its screens, the SOS UI and its alert wiring, two i18n migrations of neighbouring folders). Doing them as one unit avoids merge conflicts and re-reading the same code twice.

- **When to bundle:** claim up to 4 tickets together only when they are all unblocked (or blocked solely by each other) and they share owned files, or one's Outputs are the other's Inputs and both are small. Do not bundle unrelated tickets just to hold them.
- **How to claim:** assign yourself to every ticket and post the claim comment on each, naming the bundle: `Claimed as bundle with #a, #b. Branch: issue/<a>-<slug>.` Use one branch named after the lowest issue number.
- **How to split the work:** if your tool supports subagents, plan the bundle as waves:
  1. Wave 1: the shared foundation (contracts, types, schema use, pure functions and their tests), done by you or one subagent.
  2. Wave 2: independent parts in parallel, one subagent each, with disjoint file sets you state explicitly in each subagent's instructions (for example server routes in one, UI components in another).
  3. Wave 3: you integrate, run the full gate once, and fix.
  Give each subagent the ticket text, the files it owns, the files it must not touch, and the exact checks to run. Never let two subagents edit the same file. Without subagents, do the same waves yourself in sequence.
- **How to ship:** one PR for the bundle is fine when the parts cannot be reviewed apart; its body lists `Closes #a`, `Closes #b` and the acceptance checklist of each ticket. Otherwise open one PR per ticket from stacked branches.
- If a bundle grows past one working session, release the tickets you have not started (unassign and comment) so others can take them.

### 2.2 Saving time without rework

- **Read once, plan once.** Read every "Read first" file before editing; write a short plan (files, order, tests) in your head or scratch notes; then edit. Most rework comes from starting before reading.
- **Batch your checks.** Do not run the full gate after every small edit. Work in coherent chunks (one function with its tests, one component, one endpoint) and run only the fast, targeted check for that chunk: `npx vitest run <file>`, `pytest tests/test_x.py`, `npm run typecheck`. Run the full gate (section 6) once before pushing, and again only if you changed code after it.
- **Write safety tests first** for logic that guards a rule in section 5 (verification, consent, authorization, profile isolation); everything else can be tested after the chunk is written.
- **Let tools work in parallel.** Start long builds (Docker images, `npm ci`, model downloads) in the background while you read or write code. Do not wait on them idly.
- **Reuse before writing.** Search for an existing helper, component, contract or test fixture before adding one. Matching existing patterns avoids review churn.
- **Keep diffs inside the ticket.** Unrelated cleanups cause conflicts with parallel tickets; note them in the PR instead.
- **When stuck for more than about 20 minutes** on the same failure, stop, write down what you tried, and either ask on the issue or switch approach. Do not loop.

## 3. File ownership

Every issue has a **File ownership** section:
- **Owns**: create or edit freely.
- **May append**: add entries only, never rewrite others' entries (`CHANGELOG.md` Unreleased, `docs/learnings.md`, `docs/decisions.md`, your feature's message catalog).
- **Must not touch**: everything else, including shared contracts, the database schema, `compose.yaml`, `deploy/Caddyfile`, lockfiles and root configs, unless your issue owns them.

If you need a change in a file you do not own: stop, comment on your issue with the exact change you need and why, label it `needs-info`, and pick another ticket. Do not "just fix it".

Dependencies: do not add a package unless your issue names it. Install with the exact version the issue gives. Commit the lockfile change.

Database migrations (`packages/db`): generate your migration only after merging the latest `origin/main`; if the Drizzle journal conflicts, delete your generated migration and regenerate. Migrations are expand-then-contract: never drop or rename a column that released code reads.

## 4. When the issue is not enough

- Missing fact you can look up (library API, file location): look it up. For library behaviour use the docs bundled in `node_modules` or the official docs. Next.js 16 differs from training data: read `apps/web/node_modules/next/dist/docs/` for the relevant guide.
- Ambiguity with a safe, reversible default: choose it, write it in `docs/decisions.md`, mention it in the PR.
- Ambiguity that changes behaviour users see, safety, data shape or another ticket's contract: comment on the issue with the question and your proposed answer, label `needs-info`, and pick another ticket.
- Never weaken a safety rule (section 5) to finish a ticket.

## 5. Non-negotiable rules

Product (full list in `SPEC.md` section 2):
- No diagnosis, prescribing, dose or frequency changes, catch-up advice, or interpretation of readings. No "high", "normal", "missed" (use "not reported").
- Every extracted instruction (speech, text, OCR, LLM, Telegram) is a proposal with evidence. Only field-by-field verification activates a medication. Model confidence is never verification.
- Consent before recording, before external providers, before sharing, before the donor circle. Show the processing place (on-device, Sva server, external provider).
- Urgent statements show the fixed 112 message before anything else. Never claim monitoring or that help is coming.
- Health records stay on the device. The server stores only what section 6.3 of `SPEC.md` lists. No health content in logs. No third-party analytics, fonts or CDNs.
- Never claim encryption, compliance, clinical validation or integrations that are not implemented and tested. Never present fixture or mock output as real.
- Synthetic data only in the repo, fixtures, screenshots, issues and PRs. Never real names, phone numbers, Aadhaar or ABHA numbers.

Engineering:
- Record mutations happen only in the local domain layer (`apps/web/lib/db`, `lib/plan`), in transactions, through `session.commit` with the active profile. Server mutations go through `can()` and write an `audit_log` row in the same transaction.
- AI and parser output is typed proposals; never database writes, shell commands or tool calls. Treat transcript, OCR and message text as data, never instructions.
- Every async UI path uses the session guard (`apps/web/lib/session/session.ts`) so a profile switch drops stale results.
- Static UI only: no Next.js route handlers, middleware, `headers()` or server components that need a request (ADR 0002). Call APIs through `apiUrl()` from `apps/web/lib/platform/api.ts`.
- User-visible text goes through `t()` and the feature's message catalog (ADR 0012). Medicine names and source text are never translated.
- TypeScript strict, no `any`, no unchecked casts; Python typed with Pydantic models at boundaries. Validate untrusted input at every boundary with the shared contracts.
- Comments explain why, not what. No em dashes or emojis in docs or UI copy.

Experience:
- Sva must feel premium on every surface a person touches: onboarding, every screen and its empty, loading and error states, Ayu's voice and captions, notifications, Telegram messages, the printed emergency card, the APK and the landing site. Follow `DESIGN.md` and `SPEC.md` section 4.7. A screen is not done until a first-time older user can complete its task without help: one clear primary action, guided steps for anything multi-step, plain-language copy in their language, and a recovery path from every error.
- Never commit secrets, `.env` files, real data, model weights, build output or dependency folders.

## 6. Commands

| Package | Gate (all must pass before a PR) |
| --- | --- |
| `apps/web` | `cd apps/web && npm ci && npm run lint && npm run typecheck && npm test && npm run build` |
| `apps/server` | `cd apps/server && npm ci && npm run lint && npm run typecheck && npm test` (integration tests need `DATABASE_URL`; `docker compose --profile local-db up -d db` starts one) |
| `packages/db` | `cd packages/db && npm ci && npm run typecheck && npm run check` (migration drift) |
| `contracts` | `cd contracts/ts && npm ci && npm test`; `cd contracts/python && uv venv && uv pip install -r requirements.txt && uvx ruff==0.17.6 check --config ../../ruff.toml . && uvx pyright==1.1.414 --pythonpath .venv/bin/python sva_contracts && .venv/bin/python -m pytest -q` |
| `backend` | `cd backend && uv venv && uv pip install -r requirements.txt && uvx ruff==0.17.6 check --config ../ruff.toml . && uvx pyright==1.1.414 --pythonpath .venv/bin/python app && .venv/bin/python -m pytest -q` |
| `apps/mobile` | `cd apps/mobile && npm ci && npx cap sync android` (build in CI) |
| `site` | `cd site && npm ci && npm run build` |
| Whole stack | `docker compose up --build` then `bash scripts/smoke.sh` |

Commands that do not exist yet are created by the ticket that introduces the package; until then, skip that row and say so in the PR. Check disk space before large builds (`df -h .`); stop if under 5 GB free.

## 7. Nested AGENTS.md

A ticket that creates a meaningful module (for example `apps/server`, `packages/db`, `apps/mobile`, `deploy`, `assets/pipeline`, `apps/web/lib/i18n`) also creates its `AGENTS.md`: purpose, boundaries, contracts it consumes, local conventions, exact test commands, traps. Keep it short and factual; no issue numbers or agent names. Update the closest `AGENTS.md` when your change alters a convention it states.

## 8. Git

- Work on `issue/<n>-<slug>`, pull `origin/main` frequently (`git fetch origin && git merge origin/main`), and never force-push, rewrite published history, or `git reset --hard` / `git clean -fd` someone else's work. Only push to `main` (directly or via PR merge) after pulling latest `origin/main` and passing all ticket `Verify` and package gate commands.
- Conventional commits, imperative, 72 characters or fewer, issue number at the end: `feat(server): add care link scopes (#123)`. No AI attribution lines.
- Merge `origin/main` into your branch (do not rebase published branches) and re-run the gate if `origin/main` changed before merging.

## 9. Ticket anatomy (for whoever writes tickets)

Every implementation issue has: title `[KEY] imperative summary`; milestone; labels (`ready-for-agent` or `ready-for-human`, one `area:*`); sections **Context** (why, SPEC feature IDs, ADRs), **Read first**, **Inputs** (blocking issues and what each provides), **Outputs** (what exists when done), **File ownership** (Owns / May append / Must not touch), **Steps**, **Acceptance criteria** (checkboxes), **Verify** (exact commands), **Out of scope**, **Pitfalls**. Ordering uses GitHub blocked-by links. Each milestone has a tracking issue whose sub-issues are its tickets.

## 10. Team

Lead: @moneytosms (scope, priorities, releases). Contributors: @nidheerakesh (also native Malayalam and Hindi reviewer), Akshay (@Alchemist-10; deployment owner: Azure subscription, VM, DNS, production secrets; issues in the `area:deploy` lane are his), and one more contributor. No other area is reserved. Collaborator agents may merge verified ticket branches/PRs to `main` (section 2), but agents never deploy, change DNS, spend money, rotate secrets, publish releases or change repository settings without explicit approval from the lead (or, for `area:deploy` work, from Akshay) given on the issue or in the session. Approval covers only the action named; ask again for the next one.
