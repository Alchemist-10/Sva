# Voice licences

Local speech in the `api` image. Checked 2026-12-10 against the files the Dockerfile pins. This is a record of evidence, not legal advice; the lead decides the repository licence and any commercial use.

## Engines

| Engine | Package | Licence | Notes |
| --- | --- | --- | --- |
| Piper | `piper-tts==1.9.0` (PyPI) | GPL-3.0-or-later | Runs in-process in the API. When the API image is distributed, it is covered by the GPL. No Piper source is copied into this repository. |
| eSpeak NG | Debian `espeak-ng=1.51+dfsg-10+deb12u2` | GPL-3.0-or-later | Last-resort fallback. Piper 1.9.0 also bundles its own espeak-ng data for phonemes. |

## Voices

All from `huggingface.co/rhasspy/piper-voices` at revision `3aa81dc90fa03bbac332095ba85e1f705d495d13`, SHA-256 checked at build. The licence lines below are copied from each voice's `MODEL_CARD` at that revision.

| Locale | Voice | Dataset licence (from MODEL_CARD) | Status |
| --- | --- | --- | --- |
| `en-IN` | `en_GB-alba-medium` | CC BY 4.0 (dataset `datashare.ed.ac.uk/handle/10283/3270`) | Attribution required. |
| `ml-IN` | `ml_IN-meera-medium` | "See URL" (Kaggle IndicTTS Malayalam speech corpus) | Terms not verified. Treat as unverified. |
| `hi-IN` | `hi_IN-priyamvada-medium` | CC BY-NC-SA 4.0 | Non-commercial only. |

There is no `en_IN` Piper voice, so `en-IN` speaks with the British alba voice while the app keeps the locale `en-IN`. The alba and meera cards say they were fine-tuned from the `hifi_tts_92` English base model; the licence of that base dataset was not checked here.

## Use

Showcase use only (ADR 0001) until the lead clears commercial use. Do not describe these voices as cleared for commercial use anywhere.
