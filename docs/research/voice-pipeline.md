# Voice pipeline for Sva 1.0: smoother turns, better sound

Date: 2026-12-10. Facts carry a source; "Inference" marks my reasoning. Access date for all sources: 2026-12-10.

## Question

How should Sva make voice smoother and sound better (Malayalam, Hindi, English, code-mixed), privacy-first, on a shared 4 GB / 2 vCPU VM plus phones?

## Short answer

- Turn-taking: add client-side Silero VAD v5 through `@ricky0123/vad-web@0.0.31` (ISC, depends on `onnxruntime-web ^1.17.0`), self-hosted, for auto end-of-turn. Keep half-duplex: never listen while Ayu speaks, except a guarded barge-in (below). Keep the existing push-to-talk as the always-available fallback.
- Barge-in: arm VAD during TTS only with a high threshold and minimum speech length; also keep a big "Stop" tap. Treat voice barge-in as best-effort on phone speakers (echo risk). The recorder already requests `echoCancellation/noiseSuppression/autoGainControl`.
- STT server (default, private): keep faster-whisper base for en, IndicConformer ONNX int8 for ml/hi. Replace the hard 20 s chunking in `indic.py` with VAD-cut utterances (the code already carries a `shortcut:` note asking for this). The client VAD gives these cuts for free.
- STT showcase (consented cloud): Sarvam `saaras:v4` (current default; realtime WebSocket with interim transcripts; ml-IN, code-mix mode) at INR 0.49 per minute. Azure Speech F0 (5 audio hours/month free) is the free-tier fallback.
- TTS showcase: Sarvam Bulbul v4 Flash (INR 2 per 1,000 chars; `bulbul:v4-flash` is already wired in `sarvam.py`) or v3 (INR 3). Azure Neural F0 (0.5M chars/month free) with `ml-IN-SobhanaNeural` / `ml-IN-MidhunNeural` and many hi-IN voices is the free fallback.
- TTS private/local: Piper has `ml_IN` (arjun, meera) and `hi_IN` (pratham, priyamvada, rohan) medium voices (~63 MB each); Kokoro-82M (Apache-2.0) has Hindi but no Malayalam. Indic Parler-TTS (0.9B) and IndicF5 (0.4B) sound best among open models but are too heavy for 2 vCPU real time (Inference); use only offline-batch or GPU.
- Streaming: do sentence-level chunked TTS (synthesize sentence 1, play, synthesize 2 while playing). Skip partial STT on the CPU VM; use it only via Sarvam realtime in the consented-cloud mode.
- Privacy-maximal on-device: Silero VAD in WebView + per-language IndicConformer ONNX int8 (Android native/WASM) + Piper (ml/hi) + Kokoro or Piper en. Quality and size trade-offs are real and unmeasured; run a bake-off on staged Malayalam speech before promising.

## 1. Half-duplex turn-taking

Verified:
- `@ricky0123/vad-web` latest on npm is 0.0.31, unpacked 6.76 MB (whole package including both Silero models, not the gzipped bundle), dep `onnxruntime-web ^1.17.0`, ISC. Source: https://registry.npmjs.org/@ricky0123/vad-web/latest
- Silero v5 is opt-in via `model: "v5"`; frame is 512 samples at 16 kHz (32 ms). Self-hosting needs the ONNX Runtime WASM files served by you. Source: https://docs.vad.ricky0123.com/user-guide/silero-v5/ (via search snippet; the page now redirects to /models/).
- Silero VAD model is about 2 MB; one chunk is "30+ ms" per the README. Current releases are in the 6.2.x line (v6.2.3 README read). Sources: https://raw.githubusercontent.com/snakers4/silero-vad/v6.2.3/README.md, https://huggingface.co/qualcomm/Silero-VAD (2.27 MB, 0.24M params).
- Existing code: `apps/web/lib/voice/recorder.ts` line ~183 already sets the three audio-processing constraints; `whisper.py` already runs `vad_filter=True` server side.

Recommended design (Inference):
- State machine addition to the existing recorder: `listening` ends on VAD `onSpeechEnd`, not on the user tapping stop. Use `redemptionMs` around 1000 to 1400 ms (slower, elderly, Malayalam speakers pause more; tune on real users), `preSpeechPadMs` ~300 ms so first syllables are not clipped, `positiveSpeechThreshold` ~0.5 default. Hard cap per turn 30 s.
- Output of VAD is a Float32 16 kHz utterance: send as WAV (no MediaRecorder container quirks, simpler Safari/WebView behaviour, and exactly what the backend resamples to anyway). Raw audio stays ephemeral.
- Barge-in: while `speaking`, keep VAD running with threshold ~0.8 and require >=400 ms of speech (`minSpeechMs`) before calling `player.stop()`. Without headphones the speaker can feed back into the mic; browser AEC is imperfect on cheap Android and iOS WebViews. Ship barge-in default-off for speakerphone, on when a headset route is detected, plus tap-to-interrupt always.
- Consent invariants (AGENTS.md section 3): VAD must only run inside an explicit consented session with a visible indicator and a stop button; never "always listening". Release the MediaStream and VAD (`vad.destroy()`) on every terminal path.
- Self-host `silero_vad_v5.onnx`, the worklet and ORT WASM under the app origin (the service worker may cache them as public shell assets). No CDN: keeps offline and CSP clean.
- Library alternative: raw `onnxruntime-web` with the Silero model (~2 MB) is leaner but you rewrite the framing/hysteresis; not worth it. WebRTC VAD is lower quality; skip.

Latency budget, end of speech to first audible Ayu word (Inference, unmeasured; measure with real devices):

| Step | Budget |
|---|---|
| VAD hangover (`redemptionMs`) | 700 to 1000 ms (largest single cost) |
| Upload ~5 s utterance (16 kHz 16-bit mono is ~160 KB) | 100 to 300 ms |
| STT, local CPU | 1 to 3 s |
| STT, Sarvam/Azure | 300 to 800 ms |
| Intent + reply composition (rules) | <50 ms |
| TTS first sentence, local Piper | 200 to 600 ms |
| TTS first sentence, cloud | 300 to 700 ms |

Target: under 2.5 s cloud, under 4.5 s local. Mask the gap with a short earcon or a pre-recorded "mm" phrase (`phrases.json` exists already).

## 2. STT options (en / ml / hi, code-mixed)

| Option | Where | ml | hi | en | Notes and source |
|---|---|---|---|---|---|
| faster-whisper base int8 | server CPU | weak | ok | ok | Current for en. Whisper is not the right Malayalam engine (Inference, consistent with Vistaar finding that Indic-tuned models beat vanilla Whisper: https://arxiv.org/pdf/2305.15386). |
| IndicConformer per-language ONNX int8 | server CPU | yes | yes | no | Current ml/hi path via `onnx_asr`; no timestamps, 20 s chunks. |
| IndicConformer 600M multilingual (hybrid CTC+RNNT) | server | yes (22 langs) | yes | no | MIT, gated on HF, loads with `transformers` `trust_remote_code`; only listed WER is Hindi 13.2 on Vaani benchmark; card recommends newer "Indic-Transcribe" (25 langs). 600M is heavy for the 4 GB VM next to Postgres (Inference). https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual |
| Moonshine | browser/Android | no | no (TTS only) | yes | STT languages are en, es, de, zh, ja, ko, vi, tl, uk, ar; MIT. Useful only for English on-device. https://github.com/moonshine-ai/moonshine |
| sherpa-onnx (Android/WASM runtime) | on-device | community | community | community | No official k2-fsa ml/hi streaming model found. Third-party: `ippocode/indic-asr-onnx` (int8 Whisper fine-tunes; whisper-small-ml 358 MB), `udgamlabs/Shruti-ONNX` (55M params, 32 MB per language), `Henil1/indic-lekhan` (hi/ta/te/ur only). Unvetted quality and licences. https://huggingface.co/ippocode/indic-asr-onnx, https://huggingface.co/udgamlabs/Shruti-ONNX |
| Vosk | on-device | no official ml | hi small model | yes | Not verified this session; low priority. |
| Sarvam `saaras:v4` | cloud, consent | yes | yes | yes | 23 languages, modes transcribe/translate/verbatim/translit/codemix; REST, WebSocket realtime (interim transcripts, ms-level VAD tuning); legacy `saaras:v3-realtime`. https://docs.sarvam.ai/llms.txt, https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws |
| Azure Speech | cloud, consent | `ml-IN` real-time + fast + batch | `hi-IN` same | `en-IN` same | F0 free: 5 audio hours/month, real-time only (batch/fast not on F0). https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts, https://azure.microsoft.com/en-in/pricing/details/cognitive-services/speech-services |
| Google Cloud STT | cloud | not verified | not verified | not verified | Not researched; skip unless Azure/Sarvam fail. |

Pricing (verified): Sarvam STT INR 0.49/min pay-as-you-go (about INR 29.4/hour), INR 100 free credit on verified signup, 150 req/min limit. https://docs.sarvam.ai/api-reference-docs/getting-started/pricing. INR 100 buys roughly 3.4 hours of STT (arithmetic).

Malayalam WER evidence (thin; say so honestly):
- Vistaar-derived Malayalam WER (system unnamed in the snippet): 29.22 IndicSuperb, 35.99 CommonVoice, 20.57 FLEURS, 17.76 IndicTTS, 29.11 Kathbath. Source: https://arxiv.org/pdf/2507.15272 (via search snippet; treat as rough range for an Indic-tuned system).
- Sarvam claims "industry-leading" Malayalam WER and sub-250 ms streaming latency with no numbers or test set: marketing only. https://www.sarvam.ai/apis/speech-to-text/malayalam
- No independent Saarika/Saaras Malayalam WER found. Normalisation choices swing Malayalam WER a lot. Do your own 30-utterance medicine-name test (names, doses, Manglish) before choosing; AGENTS.md already forbids claiming calibrated confidence.

Code-mixing (Inference): Whisper and IndicConformer per-language models transliterate or drop English drug names inside Malayalam/Hindi speech. Cloud `saaras:v4` with codemix mode is the best bet; for local, keep rule extraction tolerant of Latin and native-script drug names and always show text for human verification (already the product rule).

## 3. TTS options

| Option | ml | hi | en | Size / speed | Licence | Verdict |
|---|---|---|---|---|---|---|
| eSpeak NG (current) | robotic | robotic | robotic | tiny, instant | GPL-3 (Inference; check) | Keep only as last-resort fallback |
| Piper | `ml_IN-arjun-medium`, `ml_IN-meera-medium` | `hi_IN-pratham/priyamvada/rohan-medium` | no `en_IN` voice; use en_GB/en_US | ~63 MB ONNX per voice, CPU real time (Inference: RTF well under 1 on 2 vCPU for VITS medium) | voices.json lists per-voice licences; check each before commercial use; engine licence also check | Best local quality/size trade for ml/hi. Verified voice IDs from https://huggingface.co/rhasspy/piper-voices (voices.json fetched) |
| Kokoro-82M | no | yes: `hf_alpha`, `hf_beta`, `hm_omega`, `hm_psi` | yes | 82M params | Apache-2.0 | Good en/hi local option; no Malayalam. https://huggingface.co/hexgrad/Kokoro-82M |
| Indic Parler-TTS | yes (Anjali, Anju, Harish; Anjali/Harish recommended) | yes (Rohit, Divya recommended) | yes | 0.9B params, F32 (~3.6 GB RAM, Inference); no CPU benchmark published | Apache-2.0, gated on HF | Best-sounding open Indic, but not real time on 2 vCPU (Inference). Use for pre-rendered phrase packs only. https://huggingface.co/ai4bharat/indic-parler-tts |
| IndicF5 | yes | yes | no (11 Indian langs) | 0.4B, needs reference audio + transcript | MIT, gated | Voice cloning; too heavy and adds cloning-consent burden. Card recommends newer Indic-Speak. Skip. https://huggingface.co/ai4bharat/IndicF5 |
| AI4Bharat Indic-TTS FastPitch/VITS | yes | yes | no | not verified | not verified | Not researched this session |
| Sarvam Bulbul v4 Flash / v3 | yes | yes | yes | cloud | commercial API | INR 2 / INR 3 per 1,000 chars. INR 100 free credit is about 50,000 chars at v4-flash. v3 covers 11 languages with pitch/pace/speaker. https://docs.sarvam.ai/api-reference-docs/getting-started/pricing |
| Azure Neural TTS | `ml-IN-SobhanaNeural` (F), `ml-IN-MidhunNeural` (M); no HD or styles | 9 standard voices (e.g. Swara with cheerful/empathetic styles) plus preview HD `MAI-Voice-2/2.1`, multilingual `hi-IN-Diya:DragonLatestNeural` | yes | cloud | commercial API | F0: 0.5M chars/month free, 3,000 chars per request. S1 neural list price about USD 15 per 1M chars (Central India retail API, effective 2024-02-01). https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts, https://prices.azure.com/api/retail/prices |
| Browser `speechSynthesis` | depends on device voices | usually | yes | free, zero upload | n/a | Android Chrome uses the device TTS engine (Google Speech Services lists Malayalam India; engine varies by OEM). Whether `ml-IN` is offline-capable is unverified: check `speechSynthesis.getVoices()` on target phones. Already used in `player.ts`. |

Recommendation (Inference): speaking text is short (reminders, readbacks), so a pre-rendered phrase pack (already `phrases.json` + manifest) rendered once with the best voice (Indic Parler-TTS offline on a laptop/GPU, or Bulbul) covers most spoken lines at zero runtime cost and perfect quality; use live TTS only for dynamic text (names, doses, dates).

## 4. Streaming on a 4 GB / 2 vCPU shared VM

- TTS: stream per sentence on the client. Split reply text, request sentence 1, start playback, prefetch sentence 2. Gives first-audio latency of one sentence with no new infrastructure. Cap each request (existing 5 MB WAV cap in `sarvam.py` is fine).
- Sarvam TTS HTTP/WebSocket streaming exists per their rate-limit table ("REST, HTTP streaming, and WebSocket"), but I could not load the streaming doc page (404); verify before building on it.
- Partial STT: Sarvam realtime WebSocket supports interim transcripts (verified in docs listing). On local CPU, skip: IndicConformer here has no streaming decode and Whisper partials burn CPU twice. VAD-cut utterances are the practical "streaming".
- Memory (Inference): Postgres ~0.3 to 0.5 GB, FastAPI + faster-whisper base int8 ~0.4 to 0.6 GB, two IndicConformer ONNX int8 sessions ~0.5 to 1 GB, Next.js ~0.3 GB, OS ~0.4 GB. That leaves little room for any TTS model above ~100 MB (Piper voices fit). Serialize STT jobs (code already does one job at a time via `busy`). Do not load IndicConformer 600M or Parler there. Measure with `docker stats` before deciding.

## 5. Concrete stacks

### A. Showcase (quality first, free tiers or local CPU)

- Capture: `@ricky0123/vad-web@0.0.31` (Silero v5, self-hosted) -> 16 kHz WAV.
- STT: default local (faster-whisper base en, IndicConformer ml/hi, VAD-cut). With per-session consent toggle: Sarvam `saaras:v4` (ml/hi/en, codemix mode). Free fallback Azure Speech F0 (5 h/month).
- TTS: pre-rendered phrase pack (best voice) for fixed lines; dynamic lines via Sarvam `bulbul:v4-flash` (consented) else Azure F0 `ml-IN-SobhanaNeural` / hi-IN neural / en-IN, else Piper `ml_IN-meera-medium` / `hi_IN-priyamvada-medium` on the VM, else eSpeak.
- Expected: end-of-speech to first audio 2 to 3 s cloud, 4 to 5 s local (Inference).
- Budget check: INR 100 Sarvam credit ~ 3.4 h STT or ~50k chars TTS; a demo day with testers fits, a public launch does not. Azure F0 hard-caps (no overage), so it fails closed.

### B. Privacy-maximal on-device (Android APK first)

- VAD: Silero v5 in WebView (about 2 MB model plus ORT WASM).
- STT: per-language IndicConformer ONNX int8 (as used on the server) run via native ONNX Runtime/sherpa-onnx in a Capacitor plugin; en via Moonshine or Whisper tiny/base. Size likely 100+ MB per language (Inference, verify file sizes of `indicconformer-ml/hi` already in the Docker image). Evaluate third-party `udgamlabs/Shruti-ONNX` (32 MB/language) only after a WER test.
- TTS: Piper `ml_IN-meera-medium`, `hi_IN-priyamvada-medium` (~63 MB each) + Kokoro-82M or Piper en voice; fall back to Android system TTS. Pre-rendered phrase pack to avoid runtime TTS for common lines.
- Expected: STT 1 to 4 s for a 5 s clip on a mid-range phone (Inference, unmeasured); TTS first audio under 1 s.
- iPhone without Apple account: PWA only, so use browser `speechSynthesis` plus WASM VAD; on-device ml STT in WASM is likely too heavy, so route iOS to the server local STT.

## Risks and unknowns

- No measured RTF on target hardware for any model; all latency numbers except cited ones are Inference. Do a bench on the actual Azure VM (`B2s`-class) and a mid Android phone.
- Piper voice and engine licences, and the Indic-TTS FastPitch/VITS option, were not verified. Check `voices.json` license fields before shipping.
- Malayalam WER for Saaras vs IndicConformer vs Whisper is unverified; vendor claims only.
- Gated HF models (Indic Parler-TTS, IndicF5, IndicConformer 600M) need an HF token at build time; AGENTS.md forbids runtime credentials, so bake into the image at build.
- Barge-in over loudspeaker may false-trigger; needs real-device testing, especially iOS Safari and Capacitor WebView.
- vad-web 0.0.31 pins `onnxruntime-web ^1.17.0`; check compatibility with your Next.js 16 / webpack-or-turbopack WASM handling and CSP.
- Sarvam pricing page lacks Saarika; Bulbul v2 not covered. The `saaras:v4` and `bulbul:v4-flash` names are current in docs but may change; pin in config.
- Android Chrome `ml-IN` voice presence and offline status unverified.
- Azure STT S0 standard price not retrieved (pricing page showed placeholders).

## Sources

- https://registry.npmjs.org/@ricky0123/vad-web/latest : version 0.0.31, size, deps, licence.
- https://docs.vad.ricky0123.com/user-guide/silero-v5/ : v5 opt-in, frame size, self-hosting (via search snippet).
- https://raw.githubusercontent.com/snakers4/silero-vad/v6.2.3/README.md and https://huggingface.co/qualcomm/Silero-VAD : Silero size and chunk timing.
- https://docs.sarvam.ai/api-reference-docs/getting-started/pricing : STT and TTS prices, credits, rate limits.
- https://docs.sarvam.ai/llms.txt, https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws : Saaras v4, modes, realtime, ml-IN.
- https://www.sarvam.ai/apis/speech-to-text/malayalam : Malayalam claims (no numbers).
- https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts : Azure STT/TTS locales and voices.
- https://azure.microsoft.com/en-in/pricing/details/cognitive-services/speech-services and https://learn.microsoft.com/azure/ai-services/speech-service/speech-services-quotas-and-limits : F0 allowances and limits.
- https://prices.azure.com/api/retail/prices : S1 neural TTS USD 15 per 1M chars (Central India).
- https://huggingface.co/ai4bharat/indic-parler-tts : licence, size, speakers.
- https://huggingface.co/ai4bharat/IndicF5 : licence, size, reference audio.
- https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual : 600M model, usage, Hindi WER 13.2.
- https://huggingface.co/rhasspy/piper-voices (voices.json) : Piper ml_IN/hi_IN voices and sizes.
- https://huggingface.co/hexgrad/Kokoro-82M : Kokoro Hindi voices, Apache-2.0.
- https://github.com/moonshine-ai/moonshine : Moonshine languages and licence.
- https://huggingface.co/ippocode/indic-asr-onnx, https://huggingface.co/udgamlabs/Shruti-ONNX : third-party on-device Indic ASR.
- https://arxiv.org/pdf/2305.15386, https://arxiv.org/pdf/2507.15272 : Vistaar and Malayalam WER range.
- Repo (read-only): `backend/app/providers/{indic,whisper,sarvam}.py`, `apps/web/lib/voice/{recorder,player}.ts`.
