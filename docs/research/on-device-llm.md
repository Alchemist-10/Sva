# On-device and self-hosted LLM options for Sva (Dec 2026)

Access date for all sources: 2026-12-10. "Verified" = read on a primary page this session. "Inference" = my reasoning, not sourced.

## Question

Which on-device (or self-hosted CPU) LLM options can Sva use for (a) extracting structured medication/follow-up proposals from en/ml/hi/code-mixed consultation transcripts, (b) intent classification and short answers for Ayu from verified local records, (c) OCR post-processing of prescriptions, (d) build-time UI translation, under privacy constraints with constrained JSON output?

## Short answer

- No on-device LLM has verified, benchmarked Malayalam quality at phone-runnable size. Gemma 4 E2B/E4B (Apache-2.0, "140+ languages pretrained, 35+ out of the box") is the best candidate, but Google's model card names no Indic language and gives no Indic scores. Treat Malayalam on-device LLM output as unproven until Sva runs its own eval on a synthetic en/ml/hi transcript set.
- Keep the rule-based extractor as the safety baseline (tier 0). The safety invariants (no inference of dose/strength, verification before activation) already make the LLM a proposal generator only; wrap any LLM output in the same schema validation and evidence-span check.
- Tier 1 (on-device, opt-in): Android, Gemma 4 E2B via LiteRT-LM (2.58 GB download, runs ~52 tok/s decode on GPU per Google, E2B on a flagship) for Android APK; desktop/laptop Chrome 148+: Gemini Nano Prompt API is English/Spanish/Japanese/German/French only, so useless for ml/hi. For laptops use transformers.js v4 (WebGPU) with an ONNX Gemma 4 E2B or Qwen3 1.7B/4B, or WebLLM with its XGrammar JSON-schema backend.
- iOS on-device is closed for Hindi/Malayalam: Apple Intelligence language list (published 2026-11-08, iOS 27 page) has no Hindi or Malayalam; English only for Foundation Models. Friend's iPhone = PWA + cloud fallback, or WebGPU in Safari 26 with a small model (unproven on memory limits, see Risks).
- Do not run an LLM on the 2 vCPU / 4 GB Azure VM next to whisper + Postgres. Inference: a 0.5B-1.5B Q4 model needs 0.4-1.2 GB plus KV cache and yields roughly 5-15 tok/s on 2 shared vCPUs; it competes with faster-whisper for the same two cores. I found no published benchmark for that exact config; measure with `llama-bench` before deciding. Prefer cloud fallback.
- Tier 2 (consented cloud): Gemini API free tier works for demo but free-tier content is used to improve Google products (verified), so it is unsuitable for anything but synthetic data. Sarvam is the best India-resident option: Sarvam 105B at INR 10 in / INR 25 out per 1M tokens, INR 100 signup credit, stated zero-retention option and DPDP/SOC 2 claims (retention terms need written confirmation).
- Build-time UI translation (d): this is not an on-device problem. Use Sarvam Translate API (INR 2 per 1,000 chars; a few thousand strings costs a few hundred INR) or a one-off Gemini/Sarvam 105B pass, then have a Malayalam/Hindi speaker review. Commit the strings; no runtime model.
- OCR post-processing (c): best handled by the same Tier 1/2 model fed OCR text plus the image only in consented cloud mode; on-device, Gemma 4 advertises improved OCR/handwriting, but no sourced numbers for Indic scripts. Keep human verification mandatory.

## Browser runtimes

| Runtime | Status (verified) | JSON constraint | Notes |
|---|---|---|---|
| Chrome Prompt API (Gemini Nano) | Web platform listed at Chrome 148; page last updated 2026-10-21. Desktop only (Win 10/11, macOS 13+, Linux, ChromeOS Plus). Chrome for Android and iOS "not yet supported". Needs 22 GB free, GPU >4 GB VRAM or CPU 16 GB RAM/4+ cores. | Yes: `responseConstraint` (JSON Schema or regex) | Languages: en, ja, es, de, fr; "additional languages in development". No hi/ml. Not viable for judges on mid-range phones. |
| transformers.js | v4 preview 2026-02-09; 4.3.0 release notes mention structured output and WebGPU for Safari 26+ (via search result of the GitHub releases page; not opened directly). WebGPU backend rewritten in C++ with the ONNX Runtime team. Gemma 4 E2B ONNX export exists (`onnx-community/gemma-4-E2B-it-ONNX`, from a tutorial, not first-party). | Structured output in 4.3.0 (unverified detail) | Model download is large (GB); must cache. |
| WebLLM (MLC) | Paper v2 dated 2026-04-13. Structured generation via XGrammar (JSON Schema, CFG); XGrammar-2 released 2026-05. I did not confirm latest WebLLM release or model list. | Yes (XGrammar) | Best-supported constrained decoding in browser. |
| wllama (llama.cpp WASM) | Not verified this session. Inference: CPU-only WASM, slow on phones; llama.cpp GBNF grammars work in principle. | GBNF | Fallback for no-WebGPU browsers only; likely too slow. |
| ONNX Runtime Web | Underlies transformers.js. | via transformers.js | Use through transformers.js, not directly. |
| LiteRT-LM web | JavaScript API via WebGPU/WASM; Gemma 4 E2B up to 76 tok/s on a MacBook Pro (Google blog, 2026-05-19). | JSON schema/grammar (see below) | Newer; alternative to transformers.js for laptops. |

WebGPU availability (GPUweb Implementation Status wiki, via search result): Chrome Android shipped in 121 for Android 12+ on ARM/Qualcomm/Intel GPUs; Imagination GPUs need Android 16+/Chrome 139; Samsung Xclipse still work in progress; Firefox Android not shipped. Safari 26 on macOS/iOS/iPadOS: shipped, enabled by default per the same wiki and web.dev, but a caniuse snapshot showed only "Partial". Mid-range Android phones with Mali GPUs: not confirmed; test on the judges' likely devices. Inference: a 2-3 GB model in a mobile browser tab is likely to hit memory limits; browser LLMs are a laptop story.

## Android native

- LiteRT-LM (Google AI Edge): Kotlin/C++ API stable on Android; Swift API for iOS; CPU/GPU/NPU backends. Gemma 4 E2B (2.58 GB) and E4B (3.65 GB) supported. Reported Gemma 4 E2B: ~52 tok/s decode on Android GPU (OpenCL), ~56 tok/s on iOS GPU (Metal), ~607 MB physical memory on Apple mobile CPUs with XNNPACK weight cache; MTP gives up to 2.2x on a Galaxy S26 Ultra. Constrained decoding: "strict JSON schemas or output grammars" on tool payloads; also function calling. These are flagship numbers; mid-range will be slower (Inference).
- Gemma 4: released 2026-04-02, Apache-2.0. E2B 2.3B effective / 5.1B with embeddings; E4B 4.5B effective / 8B with embeddings. MMMLU (multilingual, instruction-tuned): E2B 67.4, E4B 76.6, versus Gemma 3 27B 70.7. No Indic-specific numbers published on the model card.
- ML Kit GenAI Prompt API / AICore (Gemini Nano 2/3/4): only on supported devices (Pixel 9 to 11, Galaxy S25/S26, some Xiaomi/OPPO/vivo, per ML Kit page). Gemma 4 / Nano 4 in AICore developer preview since 2026-04-02; structured output and tool calling are "experimental"/"planned during preview". Language list not given on the page ("varies by device"). Not a mid-range floor.
- Capacitor: `@capacitor/local-llm` (CapacitorLABS, experimental, no official support) wraps Gemini Nano via ML Kit on Android (min API 28, Pixel 9+ class chip, `maximumOutputTokens` clamped to 1-256, fails when app backgrounded, AICore quotas) and Apple Foundation Models on iOS 26 (4096-token context). No structured-output mention. Other plugins: Capawesome and Capgo LLM plugins (Gemini Nano), `Cap-go/capacitor-llm` (MediaPipe tasks-genai, Gemma 3 270M recommended, possibly stale), `arusatech/llama-cpp` (llama.cpp in Capacitor). I found no LiteRT-LM Capacitor plugin. Inference: for Gemma 4 on mid-range Android, write a small custom Capacitor plugin around LiteRT-LM Kotlin, or use the llama.cpp plugin with a GGUF and GBNF grammar. Both are real engineering work.

## iOS

Apple Foundation Models framework (iOS 26+): on-device model, needs Apple Intelligence-eligible device (iPhone 15 Pro/Pro Max, iPhone 16+, per the Apple support page). Apple Intelligence languages as of 2026-11-08: English, Danish, Dutch, French, German, Italian, Norwegian, Portuguese, Spanish, Swedish, Turkish, Vietnamese, Chinese, Japanese, Korean. Hindi and Malayalam absent. Framework requires the device language to be supported (Apple Developer Forums thread). Conclusion: not usable for ml/hi. No paid Apple account also rules out native distribution, so iOS = PWA.

## Small models and Indic evidence

- Gemma 4 E2B/E4B: see above; best multilingual coverage claim, Apache-2.0, native function calling, supported by LiteRT-LM, AICore, transformers.js.
- Gemma 3 (270M/1B/4B): Google's India blog says 140+ languages including six Indian languages (undated post; names not confirmed). Gemma 3 270M is the only model sized for low-end phones (MediaPipe plugin recommends it); Inference: too small for reliable ml/hi extraction.
- Qwen3 (0.6B-4B): no study found benchmarking 0.6B/1.7B/4B on Hindi and none on Malayalam. Fragments: BhashaBench V1 shows sub-4B models weak (best 39.68% for Qwen2.5-3B in that category); IndicParam shows Qwen3-4B around 27-35. A vendor card (Bharat-Tiny-LLM v3) reports base Qwen3-1.7B at ~3% on GSM8K-Hindi (self-reported). Conclusion: poor Indic reasoning at small sizes; use only after your own eval.
- Sarvam-1 (2B, 10 Indic languages): claims to beat Gemma-2-2B and Llama-3.2-3B on Indic (Hugging Face card, vendor claim). Base-style model; not instruction-tuned for JSON. Older (2024).
- Sarvam 30B and 105B (released 2026-02-18, Apache-2.0, MoE): 30B has ~2.4B active parameters per AIKosh listing, but total weights are far too large for a phone. Artificial Analysis Intelligence Index: 105B = 18, 30B = 12, with high hallucination rates. Relevant as cloud or as self-host on a GPU, not on-device.
- Llama 3.2 1B/3B, Phi-4-mini, Krutrim, AI4Bharat small models: not verified this session; no 2026 Indic evidence found. Gap.
- Inference (rank for Sva): Gemma 4 E4B > E2B for extraction accuracy; E2B for speed/size. Plan a 50-100 utterance synthetic eval (entity F1 on drug/dose/frequency, plus "null when ambiguous" rate).

## Self-hosted CPU on 2 vCPU / 4 GB Azure VM

- No sourced benchmark for 0.5B-1.5B Q4 on 2 vCPU. Nearest data: Qwen2 3B Q4_K_M, 4 threads x86, 22.7 tok/s generation, 1.95 GiB file; llama-bench shows roughly linear scaling from 1 to 2 threads (older 7B data). Inference: a 1.5B Q4_K_M (~1.1 GB file) on 2 vCPUs lands near 8-15 tok/s; 0.5B near 20-30 tok/s; prompt processing of a 1-2k token transcript takes tens of seconds.
- RAM budget (inference): 4 GB total minus OS (~0.4 GB), Postgres (~0.3-0.5 GB), Next/Node and FastAPI (~0.5 GB), faster-whisper base int8 (~0.4 GB) and IndicConformer ONNX (~0.5-1 GB) leaves roughly 1 GB headroom. A 1.5B Q4 plus KV cache (~1.3-1.6 GB) does not fit safely; 0.5B fits but its Indic ability is negligible.
- Verdict: not viable alongside the existing stack. If kept, run only 0.5B for English intent classification, or skip and rely on rules plus cloud fallback. Verify with `llama-bench -m model.gguf -t 2 -p 512 -n 128` and `/usr/bin/time -v`.
- Constrained decoding on llama.cpp: GBNF grammars / JSON schema (`--json-schema`), Ollama `format` with JSON schema. (From general knowledge; not re-verified today. Run `ctx7 docs` before coding.)

## Constrained decoding summary

| Runtime | Mechanism |
|---|---|
| Chrome Prompt API | `responseConstraint` JSON Schema/regex (verified) |
| LiteRT-LM | JSON schema / grammar on tool payloads (verified, Google blog) |
| ML Kit Prompt API | structured output experimental/coming (verified) |
| Capacitor local-llm | none documented; output clamped to 256 tokens on Android |
| WebLLM | XGrammar JSON Schema/CFG (verified via paper) |
| transformers.js 4.3 | structured output (from release note summary) |
| llama.cpp/Ollama | GBNF / JSON schema (not re-verified) |
| Apple Foundation Models | guided generation (not verified) |

Regardless of runtime: validate with the Zod/Pydantic schema, require each proposal to quote an evidence span present in the transcript, null for unknowns, drop anything failing. Constrained decoding guarantees syntax, not truth.

## Cloud fallbacks (consented mode, synthetic/invited data only)

- Sarvam API: Sarvam 105B INR 10 / 0.25 cached / 25 per 1M tokens in/cached/out (introductory); Translate INR 2 per 1,000 characters (pay-as-you-go); INR 100 free credits on signup; no ongoing free tier described; rate limits not published. Data: developer page says inputs never used for training and zero data retention available; Trust Center is narrower (not used to train models for other customers); Document AI keeps uploads 45 days; claims SOC 2 and DPDP compliance. Get the DPA in writing. Best fit for India data residency story and Malayalam/Hindi.
- Gemini API free tier: Flash and Flash-Lite models free, but "used to improve our products" on free tier; paid tiers not used. Paid examples: Gemini 3.5 Flash-Lite $0.30 in / $2.50 out per 1M; 3.1 Flash-Lite $0.25 / $1.50; 3.8 Flash $0.75 / $3.75 through 2026-12-31, then $1.50 / $7.50. Fine for demos with synthetic data only; enable billing for any tester data. Rate limits not read.
- Groq free plan: org-level limits; example gpt-oss-120b 30 RPM, 1K RPD, 8K TPM, 200K TPD. Data retention not checked. Indic quality of its hosted models unverified.
- Azure for Students: credit amount and validity vary across Microsoft pages ($100 older; other pages show larger/90-180 day credits); a March 2026 Q&A thread reports students blocked from creating Azure OpenAI/Foundry resources. Do not plan around it; the VM credits are the scarce resource anyway.

## Recommended tiered strategy

| Tier | What | When active | Floor |
|---|---|---|---|
| 0 | Existing rules extractor + localized templates | Always; authoritative for intent routing | Any device |
| 1a | Gemma 4 E2B (E4B on 8 GB+ phones) via LiteRT-LM in the Android APK, JSON-schema constrained, extraction + Ayu answers from local records | Opt-in "on-device AI" after eval proves ml/hi quality | Android 12+, ~8 GB RAM, flagship/upper-mid SoC with GPU; 2.6 GB download over Wi-Fi |
| 1b | Same model in browser via WebLLM or transformers.js v4 on WebGPU | Laptops with Chrome/Edge, discrete or good integrated GPU, ~8 GB RAM | Skip on phones and iOS |
| 2 | Sarvam 105B (primary) or Gemini Flash-Lite (paid, not free tier) via backend proxy | Separate explicit consent for external processing; transcript text only, not audio, unless user opts in | Any device with internet |
| 3 | Build-time: Sarvam Translate for UI strings; human review | CI/dev only | n/a |

Hardware floor for judges' mid-range phones: Tier 1a will probably not run acceptably (Inference: Mali-class GPUs, 6 GB RAM, E2B at 2.6 GB leaves little headroom); they get Tier 0 plus Tier 2 on consent. Show the on-device path as a labelled capability on flagship/laptop only, consistent with the "truthful capability badges" rule.

## Risks and unknowns

- Indic quality of every sub-5B model on Malayalam and code-mixed clinical speech is unmeasured; the single largest risk. Build the eval before committing engineering time.
- Gemma 4 MMMLU is multilingual but not Indic-specific; its Malayalam tokenization cost (Inference: high token counts) raises latency.
- Mid-range Android GPU/WebGPU support (Mali, Xclipse) unverified; LiteRT-LM CPU fallback speed unknown.
- AICore Gemma 4/Nano 4 is a developer preview; production availability "later this year" per Google (2026-04-02 post); no confirmation seen of GA.
- Capacitor local-llm is experimental with a 256-token output clamp on Android; not suitable for extraction.
- Gemini pricing changes 2027-01-01; free-tier policy changes frequently.
- Sarvam retention terms: sources disagree in tone (developer page vs Trust Center vs third-party summaries); get written DPA.
- Items not verified: WebLLM latest release, wllama, Llama 3.2/Phi-4-mini/Krutrim Indic evidence, Ollama exact throughput, Apple guided generation, Groq retention.

## Sources

- https://developer.chrome.com/docs/ai/prompt-api : Prompt API languages, desktop-only, hardware, responseConstraint (2026-12-10)
- https://developers.googleblog.com/en/blazing-fast-on-device-genai-with-litert-lm/ : LiteRT-LM Gemma 4 numbers, platforms, constrained decoding (2026-12-10)
- https://developer.android.com/blog/posts/announcing-gemma-4-in-the-ai-core-developer-preview : AICore Gemma 4 preview, structured output coming (2026-12-10)
- https://developers.google.com/ml-kit/genai : ML Kit GenAI device list (2026-12-10)
- https://gemma.ai/models/gemma-4/model-card/ : Gemma 4 sizes, MMMLU, languages, license (2026-12-10)
- https://ai.google.dev/edge/litert-lm/models/gemma-4 : E2B 2.58 GB / E4B 3.65 GB (via search result, 2026-12-10)
- https://support.apple.com/en-in/121115 : Apple Intelligence languages/devices (2026-12-10)
- https://developer.apple.com/forums/thread/805378 : Foundation Models language gating (search result)
- https://machinelearning.apple.com/research/apple-foundation-models-2025-updates : framework overview (search result)
- https://capacitorjs.com/docs/apis/local-llm : Capacitor local-llm limits (2026-12-10)
- https://github.com/gpuweb/gpuweb/wiki/Implementation-Status and https://web.dev/blog/webgpu-supported-major-browsers : WebGPU status (search results, 2026-12-10)
- https://huggingface.co/blog/transformersjs-v4 and https://github.com/huggingface/transformers.js/releases : transformers.js v4 (search results, not opened)
- https://arxiv.org/html/2601.04426v2 and https://github.com/mlc-ai/xgrammar : WebLLM/XGrammar (search results)
- https://www.sarvam.ai/api-pricing : Sarvam pricing (2026-12-10)
- https://www.sarvam.ai/blogs/sarvam-30b-105b , https://techcrunch.com/2026/02/18/indian-ai-lab-sarvams-new-models-are-a-major-bet-on-the-viability-of-open-source-ai/ , https://artificialanalysis.ai/articles/sarvam-105b-Sarvam-30b-everything-you-need-to-know : Sarvam 30B/105B (search results)
- https://docs.sarvam.ai/api/platform/data-retention , https://www.sarvam.ai/trust-center , https://sarvam.ai/developers : Sarvam retention (search results)
- https://huggingface.co/sarvamai/sarvam-1 : Sarvam-1 claims
- https://aistudio.google.com/docs/pricing : Gemini pricing and free-tier data use (2026-12-10)
- https://console.groq.com/docs/rate-limits : Groq limits (2026-12-10)
- https://azure.microsoft.com/free/students/ and https://learn.microsoft.com/en-us/answers/questions/5823985/azure-student-foundry-issue : Azure student credit and Foundry block (search results)
- https://arxiv.org/pdf/2510.25409 (BhashaBench), https://arxiv.org/pdf/2512.00333 (IndicParam), https://huggingface.co/eulogik/Bharat-Tiny-LLM-v3 : small-model Indic evidence (search results)
- https://github.com/ggml-org/llama.cpp (llama-bench README via search result) : throughput data points
