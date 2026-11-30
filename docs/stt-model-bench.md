# Speech model benchmark: Malayalam and Hindi (#32)

This is a measurement for the decision on keeping or switching the speech models. Nothing in `backend/app`, the Dockerfile, Compose or the web app was changed.

The baseline is what `main` does at `4fd3c71`:

- `ml-IN` and `hi-IN` hints go to IndicConformer (`backend/app/providers/indic.py`, #63/#64). That is local ONNX int8 in 20 s chunks, with no key needed.
- `en-IN` and auto-detect stay on Whisper `base`. That path now uses `temperature=0`, which is the same as this benchmark's "temp=0" column.
- Sarvam cloud STT is opt-in and needs a key and consent, so it was not measured.

Runs:

| Run | Models | Files |
| --- | --- | --- |
| `20261130T150308Z` | `base`, `small` | [summary.md](../results/stt-bench/20261130T150308Z/summary.md), [results.json](../results/stt-bench/20261130T150308Z/results.json) |
| `20261130T153120Z` | the four Whisper models tuned for Malayalam or Hindi | [summary.md](../results/stt-bench/20261130T153120Z/summary.md), [results.json](../results/stt-bench/20261130T153120Z/results.json) |
| `20261130T160331Z` | IndicConformer `ml` and `hi`, the models `main` ships | [summary.md](../results/stt-bench/20261130T160331Z/summary.md), [results.json](../results/stt-bench/20261130T160331Z/results.json) |

**Evidence strength.** The synthetic voices (eSpeak NG and MMS-TTS) are weak evidence, since no real user sounds like them. The human recordings are stronger but tiny: 5 clips from one speaker (3 Malayalam, 1 Hindi, 1 Hinglish). The recommendation leans on the human table most. It still needs more speakers before anyone claims an accuracy figure.

## Recommendation

**Keep what `main` does now: IndicConformer for `ml-IN` and `hi-IN`, and Whisper `base` for `en-IN`. Do not add any Whisper model tuned for Malayalam or Hindi.**

| Human voice | IndicConformer (main) | Best Whisper tuned for the language | Whisper `small` | Whisper `base` |
| --- | --- | --- | --- | --- |
| Malayalam CER (3 clips) | **0.107**, 0.36 s median | 0.180 (`vrclc`), 7.2 s | 0.898, 8.3 s | 1.011, 9.4 s |
| Hindi CER (1 clip) | 0.200, 1.4 s | **0.089** (`vasista22`), 6.4 s | 0.167, 7.2 s | 0.889, 4.0 s |
| Script correct | 100% | 100% | 0% ml / 100% hi | 0% |
| Image size | 131 MiB per language | 242 MiB per language | 464 MiB | 141 MiB |
| Peak RSS | 523 to 548 MiB | 678 to 1169 MiB | 1254 MiB | 519 MiB |

1. **Malayalam:**
   - IndicConformer is the most accurate model tested on human Malayalam (CER 0.107). It got `ml-IN-today` exactly right: `ഇന്ന് ഏതൊക്കെ മരുന്ന് കഴിക്കണം`.
   - It is about 20 times faster than the Whisper models tuned for Malayalam (0.3 to 0.9 s per clip, RTF 0.12), and its model is the smallest.
   - The best tuned Whisper (`vrclc/Whisper-small-Malayalam`, CER 0.18) brings nothing on top of it.
   - `base` and `small` never produced Malayalam script at all.
2. **Hindi:**
   - IndicConformer is close (human CER 0.20) and 4.5 times faster than `vasista22/whisper-hindi-small` (CER 0.089). On MMS Hindi it was the best of all models (CER 0.031).
   - Most of its human-clip error comes from saying numbers as English words in Devanagari: `फाइव हंड्रेड` for `500`. That matters for extraction more than CER suggests, because the Indic rules (`rules_indic.py`) read digits and `मिलीग्राम`, not `फाइव हंड्रेड`. `vasista22` wrote `500`.
   - The cheaper follow-up is to normalize English number words in Devanagari to digits before extraction. Adding a second 242 MiB model that takes 6 s per command costs more.
3. **eSpeak clips:** IndicConformer is weak on eSpeak Malayalam and Hindi (CER 0.84 and 0.56). Two outputs were empty (`ml-intent-appointment` and `hi-codemix-consult`), and those lead to `NO_SPEECH`. The tuned Whisper models were better on eSpeak, but eSpeak is the least realistic voice, and on both human and MMS speech IndicConformer wins or ties.
4. **Hinglish (code-mix) is unsolved by every local model with the `hi` hint:**
   - IndicConformer, `small` and the Hindi-tuned Whisper models all write the English words in Devanagari: `मेटफॉर्म इन फाइव हंड्रेड एमजी रोज ब्रेकफास्ट के बाद एक टैबलेट लेना है`. That scores CER of about 1.0 against the Latin reference.
   - Only Whisper `base` returned near-Latin text: `Metform in 500 MG & Rose breakfasts ke baad ek tablet leena hai.` (CER 0.088).
   - Before deciding anything, try Hinglish with the `en` hint or auto-detect (Whisper on `main`), and try a romanizing Hindi model (for example `Oriserve/Whisper-Hindi2Hinglish-Swift`, Apache-2.0, not tested here).
5. **English:** keep `base`. It is fast (about 1.6 s) and adequate (CER 0.18; with `temperature=0`, as on `main`, 0.166). `small` is more accurate (CER 0.05) but takes about 5 s and needs +323 MiB.
6. **`temperature=0` on the Whisper path (now on `main`):** with no fallback, `base` went into a repetition loop on Malayalam audio (`ml-intent-appointment`: `आपाभाभाभा...`, CER 3.89). `small` did the same on two Malayalam clips. On `main` this can only happen on the auto-detect path, because `ml-IN` goes to IndicConformer. Keep a length or repetition guard in mind for auto-detect.

Trade-off summary for adding the Whisper models tuned for Malayalam or Hindi:

- Accuracy: worse for Malayalam, better for Hindi only on one human clip.
- Latency: 4.5 to 20 times slower, above the 5 s command target.
- Image: +242 MiB per language.
- License: Apache-2.0 for all four tuned models. IndicConformer's ONNX repos state MIT on the card. The upstream AI4Bharat licence was not re-checked here, so #63 should confirm it.

Not worth it on this evidence.

**Integration note, if a converted Whisper model is ever used:** `_load_model` in `whisper.py` requires `vocabulary.txt`, but `ct2-transformers-converter` writes `vocabulary.json`. The production loader would report such a model as `unavailable`.

## Candidates

| Label | Repo (pinned revision) | License | Card WER | Format used | Disk (int8 or as shipped) |
| --- | --- | --- | --- | --- | --- |
| base (main, en-IN and auto-detect) | [Systran/faster-whisper-base](https://huggingface.co/Systran/faster-whisper-base) `ebe41f70d5b6` | MIT | n/a | CT2 as published | 141 MiB |
| small | [Systran/faster-whisper-small](https://huggingface.co/Systran/faster-whisper-small) `536b0662742c` | MIT | n/a | CT2 as published (fp16, int8 at load) | 464 MiB |
| medium | [Systran/faster-whisper-medium](https://huggingface.co/Systran/faster-whisper-medium) `08e178d48790` | MIT | n/a | **not run** (time box) | 1460 MiB |
| ml-vrclc-small | [vrclc/Whisper-small-Malayalam](https://huggingface.co/vrclc/Whisper-small-Malayalam) `1cbdfda14b7f` | Apache-2.0 | 28.14 (eval set not named) | converted, int8 | 242 MiB |
| ml-arjunshaji-small-v6 | [arjunshajitech/whisper-small-malayalam-v6](https://huggingface.co/arjunshajitech/whisper-small-malayalam-v6) `0afa018c2097` | Apache-2.0 | 16.95 (thennal/GMaSC) | converted, int8 | 241 MiB |
| hi-vasista22-small | [vasista22/whisper-hindi-small](https://huggingface.co/vasista22/whisper-hindi-small) `fb4a24afc20c` | Apache-2.0 | 9.02 FLEURS, 14.12 CV11 | converted, int8 | 241 MiB |
| hi-artpark-vaani-small | [ARTPARK-IISc/whisper-small-vaani-hindi](https://huggingface.co/ARTPARK-IISc/whisper-small-vaani-hindi) `180a5e6775ea` | Apache-2.0 | 19.08 FLEURS, 26.27 CV, 18.66 Kathbath | converted, int8 | 242 MiB |
| indicconformer-ml (main, ml-IN) | [OpenVoiceOS/ai4bharat-indicconformer-ml-onnx](https://huggingface.co/OpenVoiceOS/ai4bharat-indicconformer-ml-onnx) `e3c79c0a3383` | MIT (card) | n/a on card | ONNX int8 as published, `onnx-asr` 0.12.0, sha256 matches Dockerfile | 131 MiB |
| indicconformer-hi (main, hi-IN) | [OpenVoiceOS/ai4bharat-indicconformer-hi-onnx](https://huggingface.co/OpenVoiceOS/ai4bharat-indicconformer-hi-onnx) `8960b8611af5` | MIT (card) | n/a on card | ONNX int8 as published, `onnx-asr` 0.12.0, sha256 matches Dockerfile | 131 MiB |

IndicConformer runs exactly as `indic.py` calls it: `onnx_asr.load_model("nemo-conformer-ctc", dir, quantization="int8")`, then `recognize` on 20 s chunks, joined with spaces. It is CTC, so there is no temperature and repeats are identical. It gets only its own language's clips, because `main` never routes English to it.

Conversion used `ct2-transformers-converter --quantization int8 --copy_files tokenizer.json preprocessor_config.json`, with `tokenizer.json` generated by `WhisperTokenizerFast.save_pretrained`. It ran in a throwaway venv outside the repo (transformers 4.57.6, torch 2.15.0+cpu). No weights are in the repo.

### Found on the Hub and not used

Searched with `https://huggingface.co/api/models?search=whisper%20malayalam&sort=downloads` and the same query for hindi, on 2026-11-30.

- `sajilck/whisper-small-malayalam-v2` and `vrclc/Whisper-medium-Malayalam`: gated, so the card was unreadable without login. Rejected as license unclear.
- `BettySara/betty-whisper-large-v3-malayalam-ct2`, `CXDuncan/whisper-large-v3-malayalam`, `DevOG/whisper-malayalam-medium`, `Subhadeep/*`, `leenag/whisper-small-malayalam`: no license in the card metadata. Rejected. Several are also larger than `medium`.
- `rontroy/whisper-large-v3-malayalam-ct2`, `kurianbenoy/whisper_malayalam_largev2`, `DrishtiSharma/whisper-large-v2-malayalam`, `vasista22/whisper-hindi-large-v2`, `Oriserve/Whisper-Hindi2Hinglish-Prime`/`-Apex`, `ARTPARK-IISc/whisper-large-v3-vaani-hindi`: larger than `medium`.
- `kavyamanohar/whisper-small-malayalam` (WER 86.2), `vishal98m/whisper-small-malayalam` (MIT, WER 60.8), `sujith013/whisper-medium-malayalam` (WER 64.3), `ndeclarke/whisper-small-malayalam-colab-CV17.0` (WER 65.3), `Bajiyo/whisper-small-malayalam` (WER 42.0): permissive, but their reported WER is worse than the two chosen.
- `collabora/faster-whisper-small-hindi` and `collabora/whisper-small-hindi`: CC-BY-4.0 and already CT2, but neither card reports a WER. Not tested. They are a fair third Hindi candidate for a later run.
- `Oriserve/Whisper-Hindi2Hinglish-Swift` (Apache-2.0, base-size): outputs romanized Hinglish, which could suit the code-mix case. Not tested within the cap of 2 per language. Worth a follow-up given result 4 above.
- `sabkuchswaha/...Whisper-Large-V3-Hindi`: CC-BY-NC-4.0, rejected (non-commercial).

## Method

- `scripts/stt_bench.py`. Each model runs in its own child process on CPU int8, so peak RSS (`resource.getrusage`, `ru_maxrss`) is per model. The load and decode parameters are parsed at run time from `backend/app/providers/whisper.py`, so they match production exactly:
  - load: `cpu_threads=4`
  - decode: `task="transcribe", vad_filter=True, beam_size=1, condition_on_previous_text=False`, with the default temperature fallback, and `language` from the clip locale
- Production config: 3 repeats per clip. Extra config: the same plus `temperature=0.0` (and `condition_on_previous_text=False`), 1 repeat.
- Audio is decoded with `faster_whisper.decode_audio` at 16 kHz.
- Latency is wall-clock time for `transcribe` plus consuming every segment. RTF is latency divided by audio duration. Load time and disk size are recorded per model.
- Clips: every manifest clip in Malayalam, Hindi and code-mix (eSpeak and `.mms`), the 6 English clips (edge clips excluded), and the 5 human recordings. Language-tuned models ran only on their own language plus English, since a Malayalam model gets no Hindi audio under per-locale routing.
- Metrics:
  - CER and WER come from `scripts/indic_journey.py` (NFC, lowercase, punctuation removed, Levenshtein), first production run.
  - "Script ok %" is the share of production runs whose dominant Unicode script matches the reference's script.
- Seed 32 is logged. faster-whisper's temperature fallback is not seedable from the caller, so production-config repeats can differ.
- Compute: about 61 minutes in total. `base` took 7 min, `small` 21 min, the four tuned models 29 min and IndicConformer about 1 min. `medium` was started and stopped. At the measured speed of `small` it would have needed about 60 min, which is over the 90 min box. It is also 1.46 GiB, and `small` already showed hallucination loops on Malayalam.

## Hardware

13th Gen Intel Core i7-1355U, 12 logical CPUs, 15.3 GiB RAM, Ubuntu 24.04.5 LTS, kernel 6.8.0-151-generic. No GPU used. Python 3.12.3, faster-whisper 1.2.1, ctranslate2 4.9.1, PyAV 16.0.1, onnx-asr 0.12.0, onnxruntime 1.32.0 (the same pins as `backend/requirements.txt` on main). The runs were on the host, not in the container.

## Results

Each cell is the mean over clips of first-run CER. Latency is the median across clips of the per-clip median, in seconds.

### Human voice (one speaker, highest weight)

| Model | Malayalam (3) CER | Script ok | Median s | Hindi (1) CER | Script ok | Median s | Hinglish (1) CER |
| --- | --- | --- | --- | --- | --- | --- | --- |
| base | 1.011 | 0% | 9.38 | 0.889 | 0% (Latin) | 4.04 | **0.088** |
| small | 0.898 | 0% | 8.26 | 0.167 | 100% | 7.18 | 0.983 (Devanagari) |
| ml-vrclc-small | **0.180** | 100% | 7.21 | n/a | | | n/a |
| ml-arjunshaji-small-v6 | 0.212 | 100% | 6.30 | n/a | | | n/a |
| hi-vasista22-small | n/a | | | **0.089** | 100% | 6.39 | 0.912 (Devanagari) |
| hi-artpark-vaani-small | n/a | | | 0.222 | 100% | 6.37 | 1.035 (Devanagari) |
| indicconformer (main) | **0.107** | 100% | 0.36 | 0.200 | 100% | 1.42 | 1.070 (Devanagari) |

### Malayalam, synthetic

| Model | eSpeak CER | MMS CER | Script ok | Median s (eSpeak / MMS) | Max s | RSS peak MiB | Disk MiB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| base | 0.933 | 1.003 | 0% | 2.56 / 1.80 | 21.5 | 519 | 141 |
| small | 0.923 | 0.935 | 0% | 45.9 / 30.9 | 66.9 | 1254 | 464 |
| ml-vrclc-small | 0.585 | **0.137** | 100% | 6.70 / 7.44 | 12.5 | 678 | 242 |
| ml-arjunshaji-small-v6 | **0.567** | 0.174 | 100% | 6.18 / 6.56 | 10.0 | 1169 | 241 |
| indicconformer-ml (main) | 0.842 | 0.188 | 67% eSpeak (1 empty), 100% MMS | 0.36 / 0.32 | 4.4 | 523 | 131 |

### Hindi, synthetic

| Model | eSpeak CER | MMS CER | Script ok | Median s (eSpeak / MMS) | Max s | RSS peak MiB | Disk MiB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| base | 1.069 | 0.862 | 0% (Latin, Urdu) | 2.75 / 1.75 | 11.8 | 519 | 141 |
| small | 0.453 | 0.196 | 100% | 5.50 / 5.38 | 6.4 | 1254 | 464 |
| hi-vasista22-small | 0.695 | 0.219 | 100% | 5.15 / 5.50 | 7.1 | 1085 | 241 |
| hi-artpark-vaani-small | **0.316** | 0.056 | 100% | 5.41 / 6.33 | 7.5 | 678 | 242 |
| indicconformer-hi (main) | 0.562 | **0.031** | 100% | 0.98 / 0.58 | 1.6 | 548 | 131 |

### Code-mix, synthetic (eSpeak)

| Model | Clips | CER | Note |
| --- | --- | --- | --- |
| base | 2 | 0.654 | `hi-codemix-consult` keeps `Metformin 500 MG` |
| small | 2 | 0.543 | |
| ml-vrclc-small / ml-arjunshaji-small-v6 | 1 (`ml-codemix-dose`) | 1.044 | Malayalam script for English words (`മോണിം ടബ്ല്ലിറ്റ് കഴിച്ചു`) |
| hi-vasista22-small / hi-artpark-vaani-small | 1 (`hi-codemix-consult`) | 1.0 / 1.14 | Devanagari for English words |
| indicconformer-ml / indicconformer-hi | 1 each | 0.913 / 1.0 | ml: Malayalam script; hi: empty output (gives `NO_SPEECH`) |

### English regression (6 eSpeak clips)

| Model | CER | WER | Script ok | Median s | Max s | RTF |
| --- | --- | --- | --- | --- | --- | --- |
| base | 0.177 | 0.313 | 100% | 1.66 | 2.5 | 0.56 |
| small | **0.050** | **0.083** | 100% | 5.22 | 5.9 | 1.51 |
| ml-vrclc-small | 0.165 | 0.282 | 100% | 5.65 | 13.2 | 1.55 |
| ml-arjunshaji-small-v6 | 0.230 | 0.254 | 72% | 11.2 | 23.9 | 2.23 |
| hi-vasista22-small | 0.866 | 0.981 | 17% | 7.65 | 14.4 | 2.45 |
| hi-artpark-vaani-small | 0.651 | 0.806 | 33% | 5.75 | 9.4 | 1.67 |

IndicConformer is not in this table because `main` sends English to Whisper. With `temperature=0`, as `main` now decodes, `base` English CER is 0.166.

The Hindi-tuned models break English: they transliterate it into Devanagari or translate it. That is acceptable only if English audio is never routed to them.

### Load time and memory

| Model | Load s | RSS after load MiB | Peak RSS MiB |
| --- | --- | --- | --- |
| base | 0.69 | 322 | 519 |
| small | 1.88 | 611 | 1254 |
| ml-vrclc-small | 1.36 | 540 | 678 |
| ml-arjunshaji-small-v6 | 1.04 | 540 | 1169 |
| hi-vasista22-small | 0.84 | 540 | 1085 |
| hi-artpark-vaani-small | 0.83 | 540 | 678 |
| indicconformer-ml | 1.21 | 345 | 523 |
| indicconformer-hi | 1.44 | 352 | 548 |

Peak RSS includes decoding. Larger peaks go with longer or looping decodes.

### Image size impact (estimate)

The model files are added to the API image as they are, so the image delta equals the difference in model size. The image on `main` holds `base` (141 MiB) and two IndicConformer models (131 MiB each), 403 MiB in total.

| Option | Models in image | Delta vs main |
| --- | --- | --- |
| Keep main (recommended) | base + IndicConformer ml + hi | 0 |
| Replace IndicConformer with tuned Whisper (vrclc + vasista22) | base + 242 + 241 | +221 MiB |
| Add vasista22 for Hindi only, keep IndicConformer ml | base + 131 + 241 | +110 MiB |
| Whisper small for everything, drop IndicConformer | small | +61 MiB (Malayalam unusable) |
| medium (untested) | medium + IndicConformer | +1319 MiB |

## Human recordings: how to add more and rerun

Recordings are never committed. `bench/human/` is in `.gitignore`.

1. Put recordings in `bench/human/` at the repository root. Name each one `<locale>-<id>.<ext>`:
   - `<locale>` is `ml-IN`, `hi-IN` or `en-IN` (`ml`, `hi`, `en` also work).
   - `<ext>` is `wav`, `ogg`, `m4a` or `webm`.
   - Examples: `ml-IN-consult.ogg`, `hi-IN-codemix.webm`.
   - Put `codemix` in the id for code-mix clips so they get their own table.
2. Next to each recording, add `<same name>.txt` holding the exact reference text in its normal script (UTF-8, one line). For Hinglish, write the reference the way it should appear (currently Latin).
3. Prepare a throwaway venv and the models, outside the repo:

   ```sh
   uv venv -p 3.12 /tmp/benchvenv
   VIRTUAL_ENV=/tmp/benchvenv uv pip install faster-whisper==1.2.1 ctranslate2==4.9.1 av==16.0.1 huggingface-hub==0.36.2 onnx-asr==0.12.0 onnxruntime==1.32.0
   ```

   Download each repo/revision from the Candidates table into `<models-dir>/<owner>__<name>`. Convert the tuned ones into `<models-dir>/<owner>__<name>__ct2` with `ct2-transformers-converter --quantization int8 --copy_files tokenizer.json preprocessor_config.json`. Put the IndicConformer ONNX repos in `<models-dir>/indicconformer-ml` and `<models-dir>/indicconformer-hi` (the same layout as `INDIC_MODEL_DIR`). Conversion also needs `transformers` and CPU `torch` in that venv.
4. Run:

   ```sh
   /tmp/benchvenv/bin/python scripts/stt_bench.py --models-dir <models-dir> --repeats 3
   ```

   Add `--human-dir <path>` if the recordings are elsewhere, and `--only '<regex>'` to limit models. Human clips appear in their own `human / <group> / human` tables in the new `results/stt-bench/<UTC>/summary.md`.

More speakers (at least 3 per language, different ages and phones, and some room noise) would turn this from an anecdote into evidence.
