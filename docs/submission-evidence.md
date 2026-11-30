# Frozen-build submission evidence

Use this checklist on the exact revision used for the demo and PDF. Capture evidence from synthetic profiles and staged audio only. The release gates and visual checks are defined in [SPEC.md](../SPEC.md) and [DESIGN.md](../DESIGN.md).

## Reproduce the judge build

- [ ] Record the full commit SHA, test date and timezone, CPU architecture and model, RAM, OS, Docker Engine and Compose versions, browser version, and speech provider, model revision and locale.
- [ ] From a fresh clone on a supported machine, use `docker compose up --build` with no `.env`, provider keys, accounts or preloaded model required. Open `http://localhost:3000`, verify service readiness, and record the exact commands, outcomes, first-build wall time and resulting image sizes. Label cache-warmed runs separately.
- [ ] Disconnect host internet while keeping the local service reachable. Run local speech input and audible output again and report what works. In a separate browser-offline run after caching, reload the shell, check saved records and exercise available manual recovery.
- [ ] Record the complete consultation-to-daily-use journey on this build. Show consent, live microphone capture, the real model transcript, evidence-backed review, verification and the saved plan after reload. Speak a daily query and capture Ayu's audible response and matching captions. If recording fails, report the live-capture failure and label any backup staged upload. Identify the audio source and processing path for each locale, including any fixture transcript.

## Capture candidate screenshots

Use the actual app and visible fictional-profile labels. Record the viewport, locale and active build SHA with each screenshot. If a state is unavailable, record its absence and which visual checks could not run. Use video or test output to prove audio behavior.

| Screenshot | What the viewer should see |
| --- | --- |
| Consent before capture | Selected profile, all-participant attestation, processing mode and disabled recording control before consent. |
| Active consultation | Real recording state, elapsed time and stop control. |
| Care Receipt | Exact source evidence beside an unresolved field and a clear verification action. |
| Day Sheet after reload | The verified plan appearing in the correct profile after a page reload. |
| Ayu daily query | The heard utterance, answer caption and selected profile. Capture output audio in the demo video. |
| Voice unavailable | A truthful provider or host failure state with a usable manual recovery action. |

## Record results and limitations

- Create one result per applicable T01–T15 gate in `docs/validation.md`. Record the gate ID, SHA, date, command or manual steps, expected and observed outcome, status (`pass`, `fail`, or `not tested`), and evidence path or timecode. For failures or unrun checks, record the reason and remaining limitation. The lead checks every P0 gate before calling the build release-ready.
- For timing, record clip duration and origin, locale, provider and model, case count, measurement start and end, and cold or warm state. Report median and p95 with sample counts. Record peak API memory and how it was measured. For recognition and extraction, record the fixture or staged clip IDs, evaluation criteria, exact matches and failures by language. A successful English clip alone establishes that the pipeline ran for that sample.
- Record safety and recovery checks including silence and bad media, unverified or ambiguous instructions, duplicate confirmation, stale results on profile switch, storage or host failure, no external speech requests in local mode, and audio and transcript exclusion from logs. Record which checks used real speech, fixtures or mocks. Keep real patient information and secrets out of all evidence.
- Use only recorded outcomes for the build slide. Keep proposed pilot outcomes such as fewer missed doses or follow-ups visibly labeled as future targets. Report unavailable language coverage, fixture-only paths and other material limitations in the pitch and demo where they affect claims.

## Check the submission artifacts while signed out

- [ ] Open the public GitHub repository in a signed-out session. Verify the README startup command, judge URL, license decision, source and reproducible demo instructions. Check the exact submitted revision and scan tracked content for credentials or real patient data.
- [ ] Open the public or unlisted YouTube link while signed out. Play the video with audio and verify its duration is at most 180 seconds. Check that edits and fixture or mock scenes are labeled where applicable.
- [ ] Open the pitch PDF on another device. Verify it is at most 10 MB, body text is selectable, required sections and links are readable, and each build claim points to captured evidence.
- [ ] If used, open the optional HTTPS demo link signed out and confirm it uses synthetic data. Omit the link if the live demo cannot be verified.
- [ ] The project lead checks the authenticated portal cutoff and required Wispr Flow evidence, verifies every submitted link, and confirms the fields for Sva, Round 1 continuation, Healthcare access, and Kerala. The lead makes the one-shot submission after review.
