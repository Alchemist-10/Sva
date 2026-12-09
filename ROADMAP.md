# Roadmap

What to do next, in order. Milestones and features: `SPEC.md` sections 3 and 4. Live status: GitHub milestones and issues (the source of truth for who is doing what). How to pick up a ticket: `AGENTS.md` section 2.

## How ordering works

- Each ticket's "Blocked by" links say when it can start. **Any unblocked ticket may be taken**, in any milestone; prefer the lowest milestone, then the lowest key.
- Milestones group features so each one ships complete. Unfinished features sit behind a flag, never as a broken screen.
- Waves below are computed from the dependency graph: everything in a wave can run in parallel once the earlier waves it depends on are merged.

## Right now: wave 0 (no blockers, 15 tickets)

| Ticket | Who fits | Why first |
| --- | --- | --- |
| M0-11 Provision Azure with the CLI runbook | Akshay (human) | Region and SKU policy is the biggest unknown; everything deploys here |
| M0-01 Remove Hugging Face and hosted-demo paths | any agent | Unblocks the static build and copy rewrite |
| M0-05 Full server schema (Drizzle) | any agent | Freezes the data model so server tickets run in parallel |
| M0-08 Freeze v1 API contracts | any agent | Lets UI and server work in parallel against one contract |
| M0-14 Sync-ready IndexedDB, all 1.0 stores | any agent | Freezes the local data model; avoids repeated DB version bumps |
| M0-15 i18n catalog system | any agent | Every UI ticket after it writes strings into catalogs |
| M1-03 Piper voices | backend agent | Independent; big quality win for the showcase |
| M1-04 Sentence-by-sentence speech | web agent | Independent; faster first word |
| M1-08 Animated Ayu states | design-minded agent | Independent; showcase delight |
| M1-21 DESIGN.md for 1.0 | lead or design agent | UI tickets from M1 on follow it |
| M3-01 OCR bake-off | research agent | Decides the OCR default |
| M4-02 Blood compatibility table | research agent | Needed by background matching |
| M4-08 Cited guide corpus | content agent | Feeds scam, scheme and Q&A features |
| M5-05 Gemma Indic eval | research agent | Decides whether on-device understanding ships |
| M6-01 Asset pipeline and icons | design-minded agent | Feeds manifest icons, landing, Blender |

## Waves after that

| Wave | Tickets |
| --- | --- |
| 1 | M0-02, M0-03, M0-06, M1-05, M1-06, M1-10, M1-11, M1-12, M1-13, M1-16, M1-19, M3-02, M3-04, M4-01, M4-09, M4-11, M4-12, M5-06, M6-02 |
| 2 | M0-04, M0-07, M0-16, M0-17, M1-18, M1-20, M2-06, M2-12, M3-03, M3-06, M3-07, M4-07, M6-03 |
| 3 | M0-09, M0-18, M1-01, M2-01, M2-16, M2-17, M3-05, M3-08, M4-03, M4-10, M5-01 |
| 4 | M0-10, M0-12, M1-02, M1-07, M2-02, M2-03, M2-04, M2-14, M4-04, M4-05, M5-02, M5-03, M5-07 |
| 5 | M0-13, M1-09, M1-15, M2-05, M2-08, M2-18 |
| 6 | M0-19, M1-14, M2-07, M2-09, M5-04, M6-07 |
| 7 | M1-17, M2-10, M2-11, M2-13 |
| 8 | M2-15, M4-06, M6-06 |
| 9 | M6-04, M6-05 |
| 10 | M6-08 |

Critical path to a deployed product: M0-01 -> M0-03 -> M0-04 -> M0-09 -> M0-10 -> M0-13 (plus M0-11 and M0-12 in parallel). Critical path to the full showcase story: M0-05 -> M0-06 -> M0-07 -> M2-01 -> M2-04 -> M2-05 and M2-06 -> M2-09 -> M2-10, joined by M2-13 -> M2-15 and M4-04 -> M4-06, ending at M6-04.

## Suggested lanes for four people (not reserved; any unblocked ticket is fair game)

- **Lead (@moneytosms):** review and merge continuously (the bottleneck at this scale), M1-21, M5-04, M6-08, approvals for deploy and releases, and M0-15/M0-14 if free.
- **Akshay (@Alchemist-10):** M0-11 now, then M0-04, M0-09, M0-12, M0-10, M0-13, M6-07; approves anything touching production.
- **@nidheerakesh:** server lane (M0-05, M0-06, M0-07, M2-01, M2-04, M2-06), and M1-17 native review when catalogs land.
- **Fourth contributor (and any free agent):** web lane (M0-01, M0-03, M1-04, M1-01, M1-10, M2-12, M2-13). Akshay also knows the consultation and voice code he merged, so web tickets suit him when the deploy lane is idle.

Research and content tickets (M3-01, M4-02, M4-08, M5-05) suit cheaper models; schema, auth and safety-critical tickets (M0-05, M0-07, M0-14, M2-01, M3-05, M4-04) deserve the strongest model available.

## Showcase-day minimum (if time runs short)

Ship in this priority, cutting from the bottom: M0 complete and deployed; the guided first run and premium polish on the screens in the story (M1-22, M1-23); M1 voice smoothness (M1-01, M1-02, M1-03, M1-04, M1-07, M1-08, M1-09) and Malayalam UI for the screens in the story; M2 status pill, Telegram nudges, emergency card v2 and SOS; M4 blood request with matching; M6-04 showcase seed and script; M6-03 landing. Documents (M3), native APK alarms (M5) and on-device models come next, and the story in `SPEC.md` section 1.5 still works without them (show the prescription photo as a document only).

## Next steps for the lead after this plan merges

1. Review and merge the planning PR (SPEC, AGENTS, ADRs, research, this roadmap).
2. Confirm the domain name and send it to Akshay (@Alchemist-10).
3. Ask each teammate to run their agent on wave-0 tickets using `AGENTS.md` section 2.
4. Review PRs at least twice a day; merging is what unblocks the next wave.
5. After M0-13, run the pre-showcase checklist in `docs/deploy/azure.md` once as a dry run.
