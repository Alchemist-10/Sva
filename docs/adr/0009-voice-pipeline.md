---
status: accepted
date: 2026-12-10
---

# Half-duplex voice with client VAD and barge-in; Piper for local Indic voices; cloud voices with consent

Ayu stays half-duplex (one side talks at a time) but feels hands-free: Silero VAD v5 in the browser (`@ricky0123/vad-web`, self-hosted assets, no CDN) ends the user's turn automatically, and a high-threshold VAD armed during playback lets the user interrupt Ayu (barge-in). Push-to-talk and a Stop button remain. Local speech recognition stays faster-whisper base (English) and IndicConformer int8 (Malayalam, Hindi) on the Sva server, fed VAD-cut utterances instead of fixed 20 s chunks. Local speech output replaces eSpeak NG with Piper voices (`ml_IN` arjun/meera, `hi_IN` pratham/priyamvada/rohan, an English Indian voice), about 63 MB each, eSpeak kept only as last fallback. With consent, Sarvam `saaras:v4` STT and `bulbul:v4-flash` TTS (and Azure Speech F0) give higher quality. TTS is spoken sentence by sentence so the first words play quickly. Source: `docs/research/voice-pipeline.md`.

## Considered options

- **Full duplex (always-on mic while speaking)**: rejected; phone-speaker echo and the no-background-listening rule.
- **Indic Parler-TTS, IndicF5**: rejected, too heavy for 2 vCPU.
- **Browser `speechSynthesis`**: not relied on; `ml-IN` voices are missing on many devices.

## Consequences

Piper and eSpeak licences must be checked in the ticket that adds Piper. Fixed phrases (greeting, consent prompts, errors) are pre-rendered at build time with the best licensed voice and shipped as static audio.
