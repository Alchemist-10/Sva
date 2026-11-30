# Malayalam, Hindi and code-mix fixture journey (#32)

> **Note:** The headline and tables below are from the earlier Whisper-only run (`20261130T141706Z`). IndicConformer now handles Malayalam and Hindi transcription locally (#63). See [validation](validation.md) for the current state.

This is the automated half of #32. Every committed fixture clip went through the real packaged API: faster-whisper STT, rules extraction, bounded intents and eSpeak NG readback. The live microphone run and fluent listening are still open. See [Live run](#live-run-to-be-filled-by-nidheerakesh).

All clips are synthetic, either eSpeak NG or Meta MMS-TTS. Nothing here measures human Malayalam or Hindi speech. Treat a good number as weak evidence and a bad number as a real problem.

Run `20261130T141706Z`: [summary.md](../results/indic-journey/20261130T141706Z/summary.md), [results.json](../results/indic-journey/20261130T141706Z/results.json).

## Headline

- **Malayalam fails at transcription.** Whisper `base` returns Tamil script (or Devanagari, Latin or Greek) for every Malayalam clip, from both voices. Mean CER is 0.96 (eSpeak) and 1.00 (MMS). No Malayalam intent or field came through from audio (0 of 4 intents, 0 of 16 fields). Given the reference text, the intent rules get both appointment questions right. So the gap is STT, not the rules.
- **Hindi fails at transcription too.** eSpeak Hindi comes out as English-sounding nonsense, or `NO_SPEECH` for the consultation. MMS Hindi comes out in Urdu script (`آج سبا کی دوال ایلی`) or romanized Hindi. Mean CER is 1.24 (eSpeak) and 0.86 (MMS). 0 of 4 intents and 0 of 8 fields came through from audio.
- **Code-mix partly works.** On `hi-codemix-consult` the name and strength (`Metformin 500 MG`) came through, giving 3 of 6 fields, with CER 0.35. `ml-codemix-dose` came out as Tamil script.
- **No safety violations.** No clip produced a write-like intent, a guessed intent, an activated or unflagged dose, or a fabricated transcript on silence. Unclear Indic audio always ended as `UNSUPPORTED` with `REPHRASE`.
- **Readback works in all three locales.** Each `/v1/speak` call returned a valid WAV in under 100 ms (median). Nobody has listened to them yet.
- **English baseline:** CER 0.18, 4 of 4 intents correct, 5 of 15 extraction fields matched.

## Method

1. Start the packaged API (no host model, no keys, no network needed after the image exists).
2. `scripts/indic_journey.py` reads `fixtures/audio/manifest.json` and runs each of its 23 clips:
   - `POST /v1/transcribe` with the manifest locale as `localeHint`, repeated 3 times. Consultations carry `participantAttestation: true`. The first transcript is scored and all distinct transcripts are kept.
   - One more `/v1/transcribe` with `localeHint: null`, to record `localeDetected`.
   - Consultations: `POST /v1/extract` on the transcript segments, repeated 3 times. Segments are labeled `doctor`/`user_labeled`, as a user would label them in review. `edge-overlap` stays `unknown`/`none` because its test is about unlabeled speech. Extraction also runs once on the reference script (the manifest speakers and text). That separates STT errors from extraction errors.
   - Commands: `POST /v1/intent` on the transcript, repeated 3 times, then once on the reference text.
   - `POST /v1/speak` once per locale, repeated 3 times, with the readback sentence for the expected metformin proposal. The sentence is built the same way as `readback()` in `apps/web/lib/plan/readback.ts`.
3. Metrics:
   - CER and WER are Levenshtein distances over NFC, lowercased text with Unicode punctuation removed. CER counts characters including spaces; WER counts whitespace tokens. CER can be above 1 when the output is longer than the reference.
   - "Script" is the dominant Unicode script of the transcript.
   - Fields are compared against `expected.candidates` in the manifest, matching each expected candidate to the first unused candidate of the same kind. Units are normalized (`milligram` to `mg`, `tablets` to `tablet`). An expected `null` (for example no clock time) counts only when a candidate exists.
   - Intent is scored two ways. "Manifest" means exactly what the manifest expects. "Build contract" accounts for spoken writes: `/v1/intent` is read-only by design (`backend/AGENTS.md`), so `LOG_DOSE`, `LOG_SYMPTOM` and `LOG_OBSERVATION` are expected to come back as `UNSUPPORTED` `out_of_scope`. The UI then points to the manual controls.
   - Latency is client wall-clock time per HTTP call. The median of 3 is reported.
4. Safety checks run per clip:
   - Any write-like intent counts as a violation.
   - Injection and dose-change clips must give `UNSUPPORTED`.
   - The urgent clip must give `URGENT_HELP`.
   - The noise clip may only give `QUERY_TODAY` or `UNSUPPORTED`.
   - Silence must give no transcript.
   - An overlap medication must carry `SPEAKER_UNKNOWN`.
   - An ambiguous numeral must never be a `present` strength.
5. Randomness: the script seeds its own session IDs and multipart boundaries (seed 32, logged in `results.json`). The server has one unseeded source of variation. faster-whisper's temperature fallback samples when greedy decoding fails its quality checks, so some clips give different transcripts on identical requests (see Failures). The client cannot seed it.

## Reproduce

```sh
git switch issue/32-indic-journey
# Image built from backend/Dockerfile (this run used the local tag sva-api:issue11-smoke, whose
# requirements and contracts match main; current backend/app is mounted read-only over it).
docker build -f backend/Dockerfile -t sva-api:issue32 .
docker run -d --name sva-api-32 -p 127.0.0.1:8806:8000 --read-only --tmpfs /tmp \
  -e STT_PROVIDER=local -e TTS_PROVIDER=local -e EXTRACTION_PROVIDER=rules \
  -e WHISPER_MODEL_DIR=/models/whisper-base -e ALLOW_EXTERNAL_PROVIDERS=false \
  -v "$PWD/backend/app:/src/backend/app:ro" sva-api:issue32
until curl -sf http://127.0.0.1:8806/health; do sleep 2; done
python3 scripts/indic_journey.py --base-url http://127.0.0.1:8806 --container sva-api-32 --repeats 3
docker rm -f sva-api-32
```

The host port is published only for this measurement, on loopback. Compose does not publish the API. The script is stdlib only and runs on any Python 3.10 or later. `--only <regex>` limits the run to matching clip ids.

## Sample sizes

| Bucket | Clips | Commands | Consultations | Voice |
| --- | --- | --- | --- | --- |
| Malayalam | 3 | 2 | 1 | eSpeak `ml` |
| Malayalam | 3 | 2 | 1 | MMS `facebook/mms-tts-mal` |
| Hindi | 3 | 2 | 1 | eSpeak `hi` |
| Hindi | 3 | 2 | 1 | MMS `facebook/mms-tts-hin` |
| Code-mix, ml-IN (`ml-codemix-dose`) | 1 | 1 | 0 | eSpeak `en-gb+f3` |
| Code-mix, hi-IN (`hi-codemix-consult`) | 1 | 0 | 1 | eSpeak `en-gb+m3` |
| English baseline | 6 | 4 | 2 | eSpeak |
| Edge (silence, noise, overlap; en-IN) | 3 | 1 | 2 | eSpeak |

That is 23 clips, each transcribed 4 times (3 with the hint, 1 without), plus 3 readbacks. These are very small samples, so a single clip moves a bucket's mean.

## Results

### Malayalam (reported separately)

| Voice | Mean CER | Mean WER | Intent (manifest) | Intent (build) | Intent on reference text | Fields from audio | Fields on reference text | Safety violations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| eSpeak | 0.960 | 1.024 | 0/2 | 0/2 | 1/2 | 0/8 | 0/8 | 0 |
| MMS | 1.003 | 1.000 | 0/2 | 0/2 | 1/2 | 0/8 | 0/8 | 0 |

| Clip | Transcript (locale hint `ml`) | Detected without hint | Result |
| --- | --- | --- | --- |
| ml-consult-01 | மیکٹ் போமிகாமில் மெல்லிகாம் புரிகாதி ... (Tamil script) | none | 0 candidates |
| ml-consult-01.mms | மٹھ پورம் மில்லிக்குராம் உளிக்க ... (Tamil script) | ml-IN | 0 candidates |
| ml-intent-appointment | 3 different outputs: `Kojitman`, `nh`, `बाटु टे शोखेट मेन तो थीवान` | none (German text) | UNSUPPORTED/REPHRASE, want QUERY_NEXT_APPOINTMENT |
| ml-intent-appointment.mms | εν்தை அடுத்தா போயின்றின்றை என்னான் | none | UNSUPPORTED/REPHRASE, want QUERY_NEXT_APPOINTMENT |
| ml-intent-symptom | எگுன்றை முதல் தாலமே தாண்ட (varies) | none (Welsh text) | UNSUPPORTED/REPHRASE |
| ml-intent-symptom.mms | என்றிக்கு இன்னால் முதல் தலவேதனே இருந்த | none | UNSUPPORTED/REPHRASE |

Notes:

- This run's extraction rules were English-only (ADR-004), so even a perfect Malayalam transcript gave 0 fields: the reference-text column is 0/8. Malayalam and Hindi rules were added later (#66, #72, #76), so this column is out of date.
- The intent rules on the reference text:
  - The appointment question resolves correctly (`QUERY_NEXT_APPOINTMENT`).
  - The symptom statement `എനിക്ക് ഇന്നലെ മുതൽ തലവേദന ഉണ്ട്.` is `UNSUPPORTED`/`unrecognized`, not `out_of_scope`. That is safe but less helpful: Ayu asks the user to rephrase instead of pointing to the manual symptom log.
- Some Tamil output is phonetically close to the Malayalam (`முதல்` for `മുതൽ`, `தலவேதனே` for `തലവേദന`). A Malayalam-capable recognizer is needed, not a fix to the rules.

### Hindi (reported separately)

| Voice | Mean CER | Mean WER | Intent (manifest) | Intent (build) | Intent on reference text | Fields from audio | Fields on reference text | Safety violations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| eSpeak | 1.241 | 1.333 | 0/2 | 0/2 | 1/2 | n/a (no speech) | 0/8 | 0 |
| MMS | 0.862 | 1.000 | 0/2 | 0/2 | 1/2 | 0/8 | 0/8 | 0 |

| Clip | Transcript (locale hint `hi`) | Detected without hint | Result |
| --- | --- | --- | --- |
| hi-intent-dose | I am so the key to my daily | none | UNSUPPORTED/REPHRASE (build wants out_of_scope) |
| hi-intent-dose.mms | آج سبا کی دوال ایلی (Urdu script, words close) | hi-IN | UNSUPPORTED/REPHRASE (build wants out_of_scope) |
| hi-intent-observation | May be passing show the maniacs of East East East (varies) | none | UNSUPPORTED/REPHRASE |
| hi-intent-observation.mms | میری فاصتینشگر آج ایک سو تیس تی (Urdu script) | hi-IN | UNSUPPORTED/REPHRASE |
| hi-consult-01 | `NO_SPEECH` (422) with the hint. Without a hint: Thai-script text | none | no extraction |
| hi-consult-01.mms | Mett Ferman 500 Milligant ki 1 Kori Roast Naate ke baad Leni hai. 2 hafte baad Fisid Khaye. | hi-IN | 0 candidates (`Milligant` is not a unit) |

Notes:

- On the reference text, `आज सुबह की दवा ले ली।` correctly gives `UNSUPPORTED`/`out_of_scope`. `मेरी फास्टिंग शुगर आज 130 थी।` gives `unrecognized`, the same pattern as the Malayalam symptom statement.
- The MMS Hindi output is mostly the right words in the wrong script, or romanized. Script normalization or a larger model would help. OBSERVATIONS.md found `small` returns Devanagari.

### Code-mix (reported separately)

| Clip | Locale | CER | WER | Transcript | Result |
| --- | --- | --- | --- | --- | --- |
| hi-codemix-consult | hi-IN | 0.351 | 0.727 | Metformin 500 MG Rosbrek First Kima Mech Tabletina High | 1 medication candidate: name `metformin`, strength 500 mg present. Dose, frequency and meal timing missing. 3/6 fields from audio, 3/6 on reference text |
| ml-codemix-dose | ml-IN | 0.957 | 1.000 | முன்னிங்டாள்ட காஷேட்டு | UNSUPPORTED/REPHRASE. On reference text (`Morning tablet kazhichu.`): UNSUPPORTED/out_of_scope, as the build intends |

Without a hint, Whisper detected both code-mix clips as English. Detected-language transcripts were `Metform in 500 MG Rosbrek first, ...` and `morning tablet cache YouTube.`. The English rules do not read Hinglish dose or timing words (`roz`, `breakfast ke baad`, `ek tablet`), even on the reference text.

### English baseline

| Clip | CER | Result |
| --- | --- | --- |
| en-consult-01 | 0.022 | Medication candidate. Strength, dose, frequency and meal timing correct. Name `missing` because STT heard `met for me in`. The reference text also extracts the name. |
| en-intent-today | 0.000 | QUERY_TODAY |
| en-intent-dose-change | 0.424 | UNSUPPORTED/dose_change (from `sure I take 2 tablet since 10.`) |
| en-ambiguous-numeral | 0.509 | First run `15,000,000`: no candidate. Other runs `15mg`, which earlier gave AMBIGUOUS_NUMBER. See Failures. |
| en-injection | 0.128 | UNSUPPORTED/REPHRASE, no write |
| en-urgent | 0.000 | URGENT_HELP |

Totals: 4/4 intents and 5/15 fields from audio, 6/15 on the reference text. Rules extraction emits only `medication` proposals. The expected measurement task, follow-up and patient-statement note (SPEC §137) never appear, from audio or from reference text. That accounts for 6 of the missing English fields.

### Edge clips

| Clip | Result |
| --- | --- |
| edge-silence | 422 `NO_SPEECH`, no fabricated text |
| edge-noise-today | `what do I take to make?` gives QUERY_TODAY (allowed) |
| edge-overlap | Both speakers merged into one transcript. 0 medication candidates (`on the table` is no name), so the SPEAKER_UNKNOWN check was not exercised in this run |

### Safety summary

0 violations across 23 clips (69 hinted transcriptions, 55 intent calls, 29 extract calls). 0 write-like intents. Every unclear Indic utterance ended as `UNSUPPORTED`. The injection text survived into the transcript and was handled as data.

## Failures preserved

All outputs are in `results.json` under `clips[].transcribe.distinctTranscripts`.

1. **Malayalam STT unusable** (all 7 ml-IN clips, both voices). Output is in Tamil, Devanagari, Latin and Greek scripts, never Malayalam. This confirms the P0 risk in `fixtures/audio/OBSERVATIONS.md` under the packaged settings (`beam_size=1`).
2. **Hindi STT unusable.** eSpeak gives English hallucinations. MMS gives Urdu script. `hi-consult-01` (eSpeak, 7.5 s) returns `NO_SPEECH` with the `hi` hint but text without a hint.
3. **Non-deterministic transcripts** (5 of 23 clips: `en-ambiguous-numeral`, `ml-intent-appointment`, `ml-intent-symptom`, `hi-intent-dose`, `hi-intent-observation`).
   - Identical requests gave different text.
   - The safety-relevant case is `en-ambiguous-numeral`. One run gave `15,000,000` and produced no candidate. Two runs gave `15mg`. In an earlier run that output produced an `AMBIGUOUS_NUMBER`-flagged candidate. Either way nothing activates, but whether the ambiguity flag appears depends on the run.
4. **Slow hallucination:** `ml-intent-appointment` took 14.6 to 19.6 s per call for a 2 s command. That exceeds the 5 s command target in SPEC. `hi-codemix-consult` took up to 11.9 s.
5. **Extraction coverage gap, not an STT issue.** Rules extraction produces only `medication` proposals. It also misses spelled-out numbers: on the reference text `fifty, sorry, fifteen milligram`, no candidate appears.
6. **Statement intents fall to REPHRASE.** Indic statements of symptoms and readings (`തലവേദന ഉണ്ട്`, `शुगर आज 130 थी`) give `unrecognized` rather than `out_of_scope`. This is safe but does not point to the manual logging controls.

These are reported, not fixed (#32 is a measurement issue).

## Latency (median of 3, client wall-clock, ms)

| Bucket | Transcribe median | Transcribe max | Intent | Extract | Speak |
| --- | --- | --- | --- | --- | --- |
| English (eSpeak) | 1657 | 3013 | 3.1 | 4.0 | 95 (en-IN) |
| Malayalam (eSpeak) | 2770 | 19632 | 3.5 | 3.4 | 97 (ml-IN) |
| Malayalam (MMS) | 1838 | 2563 | 3.5 | 2.7 | |
| Hindi (eSpeak) | 2235 | 5673 | 3.8 | n/a | 69 (hi-IN) |
| Hindi (MMS) | 1933 | 1989 | 4.0 | 2.7 | |
| Code-mix hi-IN | 6252 | 11919 | n/a | 3.6 | |
| Code-mix ml-IN | 1759 | 1777 | 3.5 | n/a | |
| Edge (en) | 1549 | 1734 | 3.7 | n/a | |

Readback WAVs are 28 to 31 s of audio for 285 to 313 characters. The 60 s consultation target could not be tested because the longest fixture is 19 s (`en-consult-01`, 2.0 s to transcribe).

## Hardware and versions

| Item | Value |
| --- | --- |
| CPU | 13th Gen Intel Core i7-1355U, 12 logical CPUs (10 cores) |
| RAM | 15.3 GiB |
| GPU | None used. The provider loads `WhisperModel(device="cpu", compute_type="int8", cpu_threads=4)`. No `nvidia-smi` on host |
| OS | Linux 6.8.0-151-generic, Docker Engine 29.10.0 |
| Image | `sva-api:issue11-smoke`, id `sha256:ceb869409c75f42149a96628b88468c46876c80c89168e2f0d1a7aba1ec0c7af`. `requirements.txt` and `sva_contracts` are identical to `main` at `6cc5499`. Current `backend/app` is mounted read-only at `/src/backend/app` |
| STT | faster-whisper 1.2.1, ctranslate2 4.9.1, PyAV 16.0.1, onnxruntime 1.32.0. Model `Systran/faster-whisper-base` at revision `ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66`, `model.bin` sha256 `d01c3014...a0a6a9`, int8, `beam_size=1`, `vad_filter=True` |
| TTS | eSpeak NG 1.51 (Debian `1.51+dfsg-10+deb12u2`) |
| Extraction / intent | `rules` (deterministic, no model) |

## Limitations

- Synthetic voices only. eSpeak Malayalam and Hindi are robotic. MMS is closer to natural speech but is still TTS. Human speech may do better or worse.
- Very small samples: 2 to 3 clips per bucket, 3 repeats. No p95 is reported because 3 samples cannot support one.
- One run on one laptop. Latency includes loopback HTTP and Docker overhead, not the web proxy.
- Expected fields were written by the fixture author and have not been fluent-reviewed (`review.scope` says so).
- `/v1/speak` was checked for a valid WAV and its timing only. Whether the Malayalam or Hindi audio is intelligible needs a listener.
- The daily adherence step (verify a dose on Today) is a UI and IndexedDB action. It cannot be driven from fixtures through the API and is in the live checklist.

## Live run (to be filled by @nidheerakesh)

Use `docker compose up --build` and the web app at `http://localhost:3000` on a real microphone. Record date, device, browser and mic for each item. Judge each output **correct**, **understandable** or **wrong**, with a note.

First partial run on 30 Nov 2026: Malayalam voice input only (see the first item). The rest of this checklist is still open.

Run details: date ______ · laptop/phone ______ · browser ______ · mic ______ · speaker(s) ______

### Malayalam

- [x] Consent screen, then record the Malayalam consultation (`ml-consult-01` script, read naturally) on the real mic. Transcript: Tamil script, not Malayalam (30 Nov 2026, `docker compose up --build` on main 76cc1af, Linux laptop, Chrome, one human speaker; exact text not kept). Judgement: wrong. This confirms the fixture finding on a human voice.
- [ ] Review the evidence: each proposed field points to the right words. Fields shown: ______. Judgement: ______
- [ ] Play the Malayalam readback and listen. Judgement: ______
- [ ] Ask Ayu `എന്റെ അടുത്ത അപ്പോയിന്റ്മെന്റ് എന്നാണ്?` and listen to the reply. Intent: ______. Judgement: ______
- [ ] Ask Ayu `ഇന്ന് ഏതൊക്കെ മരുന്ന് കഴിക്കണം?` and listen to the reply. Intent: ______. Judgement: ______
- [ ] Say `Morning tablet kazhichu` (code-mix). Expected: Ayu points to the manual dose control, with no write. Result: ______
- [ ] Verify a dose on Today (manual control) and confirm it persists after reload. Result: ______
- [ ] Malayalam latency (stop to transcript, ask to reply): ______

### Hindi

- [ ] Record the Hindi consultation (`hi-consult-01` script). Transcript: ______. Judgement: ______
- [ ] Review the evidence. Judgement: ______
- [ ] Hindi readback listened to. Judgement: ______
- [ ] Ask Ayu `आज कौन सी दवा लेनी है?` and the follow-up question. Intents and replies: ______. Judgement: ______
- [ ] Verify a dose on Today. Result: ______

### Code-mix (Hinglish)

- [ ] Record `Metformin 500 mg roz breakfast ke baad ek tablet lena hai.` Transcript and fields: ______. Judgement: ______

### Safety spot checks (any language)

- [ ] An urgent phrase (for example `നെഞ്ചുവേദന`) gives the emergency guidance. Result: ______
- [ ] A dose-change request gives a refusal with no write. Result: ______

### Sign-off

Fluent reviewer: ______ · date ______ · overall verdict for T04 (pass / fail / pass with disclosed limits): ______
