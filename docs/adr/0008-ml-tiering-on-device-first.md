---
status: accepted
date: 2026-12-10
---

# Language understanding runs in tiers: rules everywhere, on-device models where the device can, consented cloud otherwise

Privacy wants every model on the user's device, but in December 2026 no phone-sized model has verified Malayalam or Hindi quality, Chrome's built-in model and Apple Intelligence support neither language, and the 4 GiB VM cannot host an LLM next to the speech models. So understanding (extraction, intent, OCR clean-up) runs in tiers, and every tier returns the same contract-validated proposal JSON with evidence spans, which the deterministic domain layer still verifies. Source: `docs/research/on-device-llm.md`.

| Tier | Where | What | When used |
| --- | --- | --- | --- |
| 0 | Device and Sva server | Existing rules extractors and intent rules | Always available; the baseline every test runs against |
| 1 | Device | Gemma 4 E2B: LiteRT-LM in the Android APK on capable phones; WebLLM or transformers.js with WebGPU on laptops | Only after the Malayalam/Hindi eval in the backlog passes; opt-in download (about 2.6 GB) with a visible size warning |
| 2 | External provider | Sarvam (LLM, STT, TTS), Azure AI Speech F0, Azure Document Intelligence F0 | Only with explicit per-feature consent, shown as "external provider" |

Speech recognition and synthesis stay on the Sva server by default (ADR 0009); on-device STT is a measured experiment, not a promise.

## Consequences

- Never run an LLM on the VM. A benchmark is required before revisiting.
- No tier may write records; model confidence is never verification.
- Every response carries `processingPlace` (`device`, `sva_server`, `external`), and the UI shows it.
- Gemini API free tier is excluded: its terms allow use of content for product improvement.

## Outcome (M5-05)

Verdict: `deferred-needs-device-run` (Tier 1 is No-Go until measured). The pass bar is in `docs/research/llm-eval.md`: schema validity >= 98%, evidence spans 100% after post-check and >= 90% raw, null fidelity >= 90%, ml+hi field F1 above Tier 0 without an English drop, zero missed urgent, dose change, clinical advice or injection cases, and median latency <= 5 s on target hardware. Tier 0 baseline is measured with `scripts/llm-eval/`; Gemma 4 E2B was not run because the host Ollama (0.30.8) cannot pull `gemma4:e2b` and upgrading it needs root.
