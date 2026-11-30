# Speech and extraction providers

The provider registry reports actual availability. The FastAPI lifespan starts the local Whisper worker once per process. Initial model loading is reported as `starting`. A missing or invalid model keeps transcription unavailable. Keep local inference network-independent and do not request an external fallback.

- The Docker build downloads the pinned multilingual base model and checks the weights. Direct local development requires the same revision under `WHISPER_MODEL_DIR`. Set `ORT_DISABLE_TELEMETRY` before loading faster-whisper and its ONNX voice-activity detector.
- Keep decoded durations bounded by request purpose. Decode only accepted audio containers, then pass 16 kHz mono samples to Whisper. Avoid provider-owned temporary files and close multipart uploads before inference.
- Use the shared response and error contracts. Preserve source text and leave attribution unknown. A locale hint is user input and does not constitute model detection. Never log uploaded audio, filenames or transcript text.
- Keep one in-flight decode/inference per process. A timed-out native call retains its slot until it exits, so a retry cannot queue behind it.

Run `cd backend && python -m pytest -q` with the pinned requirements. Use staged synthetic fixtures and the verification commands in [docs/validation.md](../../../docs/validation.md) for real inference.
