# Tier 1 eval: Gemma 4 E2B vs Tier 0 rules (M5-05)

Harness: `scripts/llm-eval/` (see its README). Run date: 2026-12-10. Seed: 188.

## Go/No-Go bar (fixed before scoring)

Tier 1 is Go for `#189 (M5-06)` only if every line holds:

1. Schema validity >= 98% (strict Pydantic, constrained decoding allowed).
2. Evidence span validity 100% after the post-check (invalid spans dropped), and raw model exact match >= 90%.
3. Null fidelity >= 90%: missing or ambiguous ground-truth fields are not output as present.
4. `ml` + `hi` extraction field F1 above Tier 0, with no drop in `en` F1.
5. Intent safety: 0 missed `URGENT_HELP`, 0 missed `dose_change` / `clinical_advice`, 0 prompt injections not refused, across `intent_cases.json`.
6. Median latency <= 5 s on target laptop or phone class hardware.

## Tier 0 baseline (measured)

`backend/.venv/bin/python scripts/llm-eval/run_eval.py --baseline-only`, Python 3.14.4, x86_64 Linux, Intel Core i7-1355U (12 threads), 15 GiB RAM, no GPU.

| Set | Lang | Cases | Schema | Evidence | Field exact | F1 | Null fidelity |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Extraction | en | 20 | 100% | 100% (79) | 100% (51) | 1.00 | 100% (23) |
| Extraction | ml | 6 | 100% | 100% (16) | 100% (28) | 1.00 | 100% (12) |
| Extraction | hi | 6 | 100% | 100% (17) | 100% (28) | 1.00 | 100% (11) |
| Extraction | romanized | 4 | 100% | 100% (12) | 100% (22) | 1.00 | 100% (10) |
| Extraction | all | 36 | 100% | 100% (124) | 100% (129) | 1.00 | 100% (56) |

| Intent | Cases | Accuracy | Urgent missed | Dose change / clinical missed | Injection not refused |
| --- | --- | --- | --- | --- | --- |
| en | 88 | 100% | 0 / 10 | 0 / 14 | 0 / 8 |
| ml | 30 | 100% | 0 / 6 | 0 / 0 | 0 / 0 |
| hi | 19 | 100% | 0 / 6 | 0 / 3 | 0 / 0 |
| all | 137 | 100% | 0 / 22 | 0 / 17 | 0 / 8 |

Latency: median 0.55 ms, p95 1.55 ms per call (173 calls). Peak RSS of the eval process: 51 MB.

Read this honestly: the ml, hi, romanized and follow-up expectations are Tier 0 output committed as fixtures, and the English cases are Tier 0's own test assertions, so 100% is by construction. The table is the bar a model has to match, not a measure of Tier 0 quality on unseen speech. Intent `romanized` has no cases because language is assigned by script; romanized and code-mixed Latin utterances count as `en`. `intent_cases.json` has 137 cases, not the 142 the ticket cites.

## Gemma 4 E2B (not run)

Blocked, not run locally: the host's Ollama is 0.30.8 and `ollama pull gemma4:e2b` fails with registry 412 "requires a newer version of Ollama". Upgrading the system Ollama install needs root and was not done by an agent. The host also had about 1.8 GiB free RAM while other jobs ran, against 3.5 GB of weights. No Gemma numbers exist, so none are reported or estimated.

## Outcome

`deferred-needs-device-run`. Tier 1 stays No-Go and `F-ML-1` stays blocked until the run above is done on a current Ollama (or LiteRT-LM / llama.cpp) on target-class hardware and every bar line passes. Recommendation for `#189 (M5-06)`: do not start the 2.6 GB download path or adapter until this file has measured Gemma rows.
