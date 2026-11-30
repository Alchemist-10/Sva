# Sva pitch narrative

Draft for **India Runs on Voice** · Healthcare access · Kerala

Use the seven sections below as the source for the pitch PDF. The workflow describes the prototype design. Add observed results only from the frozen build, using the [submission evidence checklist](submission-evidence.md).

## 1. Your health, in your words

**Sva helps Indian households turn spoken care instructions into a routine they can review and follow.** Ayu is the voice companion for capturing a consultation, checking what was understood and asking about the plan later.

## 2. The work that begins after a consultation

An older adult in Kerala may hear instructions in Malayalam with medicine names and timings in English. A family caregiver may need to piece together those instructions from a conversation, a prescription and a reminder slip. A patient with recurring follow-ups has to repeat that work after each visit.

Our Round 1 concept, Saarthi, centered on helping families organize care through voice. Sva carries that idea into one testable journey. A patient can trace a proposed instruction back to the consultation, verify it and ask Ayu about it later.

## 3. From a conversation to Today

1. After everyone agrees to recording, the user captures a brief fictional consultation. Ayu prepares a transcript for review.
2. The Care Receipt puts proposed instructions next to the words that support them. The user can correct the transcript and leave unclear fields pending. The user verifies each critical medication detail against the prescription or with the clinician before applying it.
3. Today shows the verified schedule and confirmed follow-up reminders. A user can ask about the plan, hear Ayu's reply and read the same text. Any report of a dose taken requires confirmation.

Use an actual Care Receipt and updated Today screenshot from the same session. Show one uncertainty that stays pending. The evidence checklist specifies what the release candidate must demonstrate.

## 4. How the prototype runs

| Dependency | Job |
| --- | --- |
| Next.js and FastAPI in Docker Compose | Serve the web app and process speech through a private API. Initial image and model downloads require internet. The target judge startup uses `docker compose up --build` with no account or key. |
| Multilingual faster-whisper, AI4Bharat IndicConformer (Malayalam and Hindi) and eSpeak NG on the Docker host | Convert speech to a reviewable transcript and text to audible replies. The browser reaches the local host for these features. |
| IndexedDB in the browser | Keep care records on the device, separated by the selected synthetic profile. |
| Constrained extraction and verified writes | Prepare evidence-linked proposals and commit only eligible items after explicit review. |

Use the frozen build's actual readiness and language results in the PDF. Optional Sarvam speech is implemented as opt-in (off by default, needs a key and consent). Interoperability integrations are future scope. The hackathon demo uses fictional records and a local host.

## 5. Where the design needs care

| Risk | Design response and evidence needed |
| --- | --- |
| Mixed speech, noise or a drug name the model mishears | Preserve source text and show missing or uncertain values. Measure English, Malayalam and Hindi/code-mix separately and identify where correction was necessary. |
| An incorrect instruction reaches Today | Require field-by-field verification of critical details. Exercise ambiguity, wrong attribution, invalid evidence and retries before counting the gate as passed. |
| A shared device exposes another profile's records | Keep the active profile visible. Verify isolation and the discard of in-flight requests after switching. Demonstrate consent and use synthetic recordings and records. |
| The host is unreachable, or the user cannot hear or speak | Test readable captions, manual recovery and existing local records. Closed-app reminders carry no exact delivery guarantee. |

## 6. What we can report

At release freeze, report the commit, environment, number and origin of audio samples, the outcome of the consultation-to-Today flow and the measured speech results. Keep the exact commands and evidence in the release record. Show which cases passed, failed or still need testing. The pitch draft has no measured patient outcomes.

## 7. A staged launch and proposed impact

Start with a reproducible fictional demo. Next, run a small clinician-reviewed usability and safety evaluation after privacy and clinical approval. Use results to improve accessibility, language coverage and error recovery. Broader consented use would require a security and clinical review and a validated retention and deletion policy. Hospital or caregiver integrations would follow a separate validation phase.

For a possible 90-day study of up to 500 patients and caregivers after approvals, compare a consented baseline with follow-up. Report sample sizes, missing data and attrition. These are proposed targets for that study or a separate controlled evaluation.

| Proposed target | How to measure it |
| --- | --- |
| 30% fewer self-reported missed doses | Compare the rates reported by participants before and during the study. Keep unreported doses separate. |
| 25% fewer missed follow-ups | Compare missed follow-up rates among scheduled visits, using consented records where available. |
| 50% less time organizing visit instructions | Compare median completion time for the same set of care-organization tasks. |
| 85% independent voice workflow completion | Count participants who finish the defined voice tasks without facilitator help and report the denominator. |
| 95% exact match on supported extracted fields | Compare explicitly stated fields with a clinician-reviewed reference. Count omissions as misses and report performance by language. Verification remains required regardless of accuracy. |

Source for product scope and evaluation targets: [SPEC.md](../SPEC.md). Source for the visual requirements: [DESIGN.md](../DESIGN.md).
