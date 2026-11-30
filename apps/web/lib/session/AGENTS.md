# lib/session

`SessionManager` (`session.ts`) is the one invalidation mechanism. `ProfileProvider` stores the new active profile, then calls `switchTo`, which aborts the old `signal` and starts a new session. Every async path below must stop or drop its result when that happens.

Rules:

- Fetches, recorders and playback take `session.signal`. Results are applied only through `guard(s, work)` or after `isCurrent(s)`.
- A confirmation (report, snooze, measurement, symptom, receipt apply, note keep) keeps the session it was prepared in and saves through `commit(s, (profileId) => repo.write({ activeProfileId: profileId, ... }))`. `commit` refuses a stale session, passes that session's profile (never the one active now) and turns any result or failure that settles after a switch into `StaleSessionError`, which the UI ignores silently.
- Repositories re-check inside the write transaction that the profile is still the active one (`isActive` in `lib/db/profiles.ts`, or the `meta` read in observations and symptoms). A stale preview can only fail; it never writes for the new profile.
- `SpeechPlayer` stops audio that is already playing when its session signal aborts, so no component cleanup is needed for silence.

| Path | Gap found | How it is invalidated | Test |
| --- | --- | --- | --- |
| Capture and transcription (#11, `recorder.ts`, `RecordConsultation`) | Already safe | Recorder cancels on `signal` abort (tracks stopped, upload aborted); `done` only while `live()`, so the draft is never opened | `recorder.test.ts` (profile switch), `profile-switch.test.ts` (transcription) |
| Extraction suggestion (#13, `extract.ts`, `MedicationReceipt.suggest`) | Safe, now uses `guard` | `signal` on `/api/extract`; `guard` drops a late reply even if the fetch ignored the abort | `profile-switch.test.ts` (extraction) |
| Read aloud (#18, `readaloud.ts`, `ReadAloud`) | Playing audio kept playing until component cleanup | `guard` on `/api/capabilities`, `signal` on `/api/speak`; player pauses on abort | `readback.test.ts`, `profile-switch.test.ts` (readback) |
| Welcome audio (`AyuWelcome`) | Same as above | Player stops on `signal` abort, plus effect cleanup | `player.test.ts` (session invalidated) |
| Ask Ayu intent, reply speech, pending choice (#19, #20, `ask.ts`, `answer.ts`, `AskAyu`) | Reply audio relied on unmount | Panel keyed by session; `signal` on `/api/intent` (returns `aborted`); player pauses on abort; `resolveChoice` needs the same session and profile | `ayu.test.ts`, `profile-switch.test.ts` (Ask Ayu) |
| Dose report and snooze (#22, #23, `TodayDoses`) | Preview used the profile active at click; repository did not check the active profile; a late result notice and stale reload could show for B (reload hid B's doses until the next tick) | Preview keeps its session; `commit`; `isActive` in `report`/`snooze`; reload through `guard` | `profile-switch.test.ts` (report, delayed report, snooze) |
| Reminder time (`TodayDoses.save`) | Late error and reload could show for B; repository did not check the active profile (#71) | `commit` and `guard`; `isActive` in `setReminder` | `profile-switch.test.ts` (delayed setReminder) |
| Retained consultation create, revision and discard (#10, `ConsultationWorkspace`, `NewTranscriptForm`, `RecordConsultation`, `TranscriptEditor`) | Repository did not check the active profile, so a create that settled after a switch stored A's draft while B was active (#71) | Workspace keyed by session (a late error lands on the unmounted old workspace, so nothing shows for B); `isActive` in `create`, `addRevision`, `discard`. Session-only drafts (`MemoryDraftStore`) write nothing and are dropped on unmount | `profile-switch.test.ts` (delayed create, addRevision, discard) |
| Measurement and symptom (#24, #25, `RecordMeasurement`, `RecordSymptom`) | Late notice and stale reload could overwrite B's list | Preview keeps its session; `commit`; repository `meta` check (already there); reload through `guard` | `profile-switch.test.ts` (measurement and symptom) |
| Receipt apply and correct, follow-up, measurement task, note (`components/receipt/`) | Repositories did not check the active profile | `commit` with the receipt's session; `isActive` in `PlanRepository.check` and `NoteRepository.keep`; workspace keyed by session | `profile-switch.test.ts` (receipt apply) |
| Export and pre-visit summary (`ExportProfile`, `PreVisitSummary`) | Already safe | Read only; `guard` plus preview keyed by session id | `export.test.ts`, `summary.test.ts` (data); session tie is in the component |
| Capability (#30, `useCapability`) | Not profile data | Shared across profiles on purpose; holds no records | `capability.test.ts` |
