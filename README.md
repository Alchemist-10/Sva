<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="Sva: your health, in your words. Illustration of the Care Receipt: the doctor's line 'Start ramipril 2.5 mg tablets. Take one tablet before breakfast every day' becomes medicine, strength, dose, frequency and timing, each shown beside the words it came from; the unstated start date stays empty; after checking, the medicine appears on Today.">
</p>

Sva turns what a doctor says during a consultation into a care plan the patient can check and follow. Every proposed instruction sits next to the exact words it came from, and nothing reaches the daily plan until the patient ticks each field. Ayu, the voice companion, reads the plan aloud and answers simple questions about it in English, Malayalam or Hindi.

> [!IMPORTANT]
> **Demo prototype with fictional data only.** Sva is not a medical device and gives no medical advice. Do not enter real patient information.

Built for **India Runs on Voice** (healthcare access, Kerala).

<p align="center">
  <a href="https://youtu.be/QilSAeDPArM"><b>▶ Watch the demo (3 min)</b></a>
  &nbsp;·&nbsp;
  <a href="https://moneytosms-sva.hf.space"><b>Try the live app</b></a>
  &nbsp;·&nbsp;
  <a href="https://moneytosms.github.io/Sva/"><b>Project site and guide</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/moneytosms/Sva/blob/main/docs/pitch/sva-pitch-deck.pdf"><b>Pitch deck (PDF)</b></a>
</p>

<p align="center">
  <a href="https://youtu.be/QilSAeDPArM"><img src="https://img.youtube.com/vi/QilSAeDPArM/maxresdefault.jpg" width="720" alt="Sva demo video: Meera's story, why it matters, and the live app from consent to Ask Ayu"></a>
</p>

The live app and the demo use fictional data only.

## Quick start

```sh
docker compose up --build
```

Then open **http://localhost:3000**. No `.env`, accounts or API keys are needed.

- **Needs:** Docker Engine with Compose v2, about 2 GB of disk for the two images plus build cache, internet for the first build only
- **First build downloads:** Base images, Python and npm packages, and the multilingual [faster-whisper `base`](https://huggingface.co/Systran/faster-whisper-base) model, and the two AI4Bharat IndicConformer ONNX int8 models for [Malayalam](https://huggingface.co/OpenVoiceOS/ai4bharat-indicconformer-ml-onnx) and [Hindi](https://huggingface.co/OpenVoiceOS/ai4bharat-indicconformer-hi-onnx), about 138 MB each (revisions and SHA-256 pinned in `backend/Dockerfile`)
- **Measured:** Images: `api` 1.61 GB, `web` 422 MB. A fresh clone built with `--no-cache` in 268 s on the Linux machine below (30 Nov 2026, base images already pulled); the stack was healthy 9 s after `up`. Your time depends on your connection.
- **Tested on:** Linux x86_64 (Intel Core i7-1355U, 16 GB RAM) and Windows with Linux amd64 containers (Intel Core Ultra 5 125H). ARM hosts are untested.
- **Runtime:** Speech recognition, spoken replies and extraction run inside the `api` container on CPU. The host needs no internet after the build.

The web port is bound to `127.0.0.1` only. A phone on the same network needs HTTPS for the microphone, because browsers allow recording only on `localhost` or a secure origin.

## Try the demo

1. On the welcome screen, choose **Try the demo**. Meera and Arjun are fictional.
2. On **Today**, choose **Start a consultation**. For a recording, choose **Start recording** and confirm everyone agreed. To rehearse without a microphone, choose **Type or paste what was said**, select **English**, and choose **Open transcript** after entering `Start ramipril 2.5 mg tablets. Take one tablet before breakfast every day.`
3. On **Visit review**, expand **Transcript**, choose **Edit transcript**, label the paragraph **Doctor**, and save the new revision.
4. Choose **Review medicine** and check the fields and their source words on one screen. If several medicines are listed, choose one to review. Open **Edit medicine details** to correct a value or retry suggestions. Leave unstated values empty.
5. Choose **Read aloud** to hear the proposal. Select the verification method, check every field and choose **Add to Meera's care plan**.
6. On **Today**, check the dose and its reminder time. Use **Report this dose** to select and confirm a self-report, or choose **Talk to Ayu** and ask "What is due today?"

To start over, open **Profile and settings** and choose **Reset demo**. Review the list of records to be removed before confirming.

## How it works

<p align="center">
  <img src="./assets/readme/workflow.svg" width="100%" alt="Four steps: consent then record or type; review the transcript and mark the doctor; check the Care Receipt where each value sits beside its source words; follow the plan on Today and ask Ayu by voice or text.">
</p>

- **Evidence, not guesses.** Extraction is rule-based. A value is proposed only when the transcript states it, and each one links to an exact span of the doctor's words. Ambiguous or missing values stay empty.
- **The patient verifies.** Every critical field must be ticked before a medicine is added. Reading aloud is offered as a check, never as verification.
- **Bounded voice.** Ayu answers a fixed set of questions (what is due today, the next follow-up, what the doctor said) and refuses dose changes, clinical advice and instructions hidden in speech. Urgent phrases get a prompt to call for help.
- **Shared-device safety.** Records are separated by profile. Switching profile cancels any recording, request, playback or open confirmation from the previous profile.

<p align="center">
  <img src="./assets/readme/architecture.svg" width="100%" alt="The browser runs the Sva web app and stores every record in IndexedDB per profile. It calls same-origin /api routes, never cached. On the Docker host, Next.js on 127.0.0.1:3000 proxies to a FastAPI service with no host port, running faster-whisper base on CPU, eSpeak NG, rule-based extraction and bounded intent rules.">
</p>

| Part | Stack | Why |
| --- | --- | --- |
| Web app (`apps/web`) | Next.js App Router, React, IndexedDB, service worker | Installable on a phone; records stay on the device; the app shell opens offline |
| Speech API (`backend`) | FastAPI, faster-whisper `base` int8 (English, auto-detect), IndicConformer ONNX int8 (Malayalam, Hindi), eSpeak NG, optional Sarvam (off by default) | Local and keyless by default; stateless, so no health data is stored on the server |
| Contracts (`contracts`) | Zod and Pydantic schemas with shared fixtures | One frozen request and response shape for both sides |

## Languages and limits

- **Screen text is English.** Ayu's spoken replies, readback and question matching cover English, Malayalam and Hindi. Ayu's Malayalam and Hindi answer wording is an unreviewed draft pending fluent-speaker review. Read-aloud templates were approved by a team member, not by a clinician.
- **Malayalam and Hindi recognition runs locally but has not been tested by a fluent speaker.** IndicConformer transcribes them on the API CPU. On synthetic MMS test clips the output is in native script; the eSpeak clips are still poor. For a few seconds after startup, these requests return a retryable "still loading" error. See [validation](docs/validation.md) and the [Indic fixture results](docs/indic-journey.md). Typing the transcript always works, and unclear speech never triggers a change.
- **Extraction reads English, Malayalam and Hindi phrasings**, including spelled strengths. It has no drug dictionary, so a misheard medicine name is kept as written or left empty. Human review is still required.
- **Prepared questions** can show a possible answer from the transcript as soon as it is available, including when the speaker is unknown. The local multilingual E5 model ranks exact passages when the rules find no match. It uses about 135 MB of pinned model files in the API image. The patient confirms who said the quoted words before marking a question answered. With a custom local API, point `ANSWER_MODEL_DIR` at the E5 files packaged by the [API Dockerfile](backend/Dockerfile).
- **The voice is robotic.** eSpeak NG is small and local, not natural sounding.
- **Without the speech service**, saved records, today's doses and typed questions to Ayu keep working. See [offline care](docs/offline-care.md) and the [offline shell](docs/offline-shell.md).
- Reminders show while the app is open. There is no guaranteed notification when it is closed.

## Privacy

- Care records live only in the browser's IndexedDB. Export a profile as a file or delete it from the profile section.
- Audio is held in page memory, sent once to the local API and discarded. The API keeps no database and does not log audio or transcripts.
- Every `/api` response is `Cache-Control: no-store`, and the service worker never caches them.
- **Optional Sarvam speech is off by default.** Audio goes to Sarvam only when `ALLOW_EXTERNAL_PROVIDERS=true` is set, a key is available (a server key, or your own key typed in Settings and kept in tab memory only), and you turn on the separate consent toggle for that tab. Sarvam authentication, credit or outage failures fall back to local recognition, labeled as local. The Compose setup is keyless and never contacts Sarvam.

## Development and tests

```sh
# Contracts
cd contracts/python && pip install -r requirements.txt && python -m pytest -q
cd contracts/ts && npm ci && npm run typecheck && npm test

# Speech API
cd backend && pip install -r requirements.txt && python -m pytest -q

# Web app
cd apps/web && npm ci && npm run lint && npm run typecheck && npm test && npm run build
```

CI runs the same commands and a keyless `docker compose up --build` check on every push ([workflow](.github/workflows/ci.yml)). Measured results are in [validation](docs/validation.md), the [release gate](docs/release-gate.md) and the [Indic fixture results](docs/indic-journey.md).

| Document | Contents |
| --- | --- |
| [SPEC.md](SPEC.md) | Product scope, invariants, release gates |
| [DESIGN.md](DESIGN.md) | Visual system and screen specifications |
| [AGENTS.md](AGENTS.md) | Contributor and coding-agent rules |
| [docs/decisions.md](docs/decisions.md) | Architecture decisions |
| [docs/pitch.md](docs/pitch.md) | Pitch narrative |

## License and acknowledgments

No license has been chosen yet. Until the project lead adds one, all rights are reserved.

Sva builds on [faster-whisper](https://github.com/SYSTRAN/faster-whisper) and the [Systran/faster-whisper-base](https://huggingface.co/Systran/faster-whisper-base) model (MIT), [AI4Bharat IndicConformer](https://huggingface.co/OpenVoiceOS/ai4bharat-indicconformer-ml-onnx) Malayalam and Hindi models in an ONNX export by OpenVoiceOS (MIT per the model card), [onnx-asr](https://pypi.org/project/onnx-asr/) (MIT), [eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0, used as a separate program), [Next.js](https://nextjs.org) and [FastAPI](https://fastapi.tiangolo.com). [Sarvam AI](https://www.sarvam.ai) is an optional external API and is not bundled. Test audio sources and licenses are listed in [fixtures/audio/LICENSES.md](fixtures/audio/LICENSES.md). Each dependency keeps its own license.
