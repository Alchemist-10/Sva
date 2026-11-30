# Validation

## Local Whisper transcription (#8)

Run from the repository root with Docker Compose. The first image build downloads four files from [Systran/faster-whisper-base](https://huggingface.co/Systran/faster-whisper-base/tree/ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66), a multilingual model listed under the MIT license. The build pins that revision and checks the SHA-256 of the weights. The running API uses the packaged model on CPU in int8 mode.

```sh
docker compose up --build -d
curl -sS http://localhost:3000/api/health
```

Wait for `stt.state` to be `ready`. The health endpoint can still return 503 while speech output or extraction is unavailable. Send the repository's fictional sample audio to the same-origin web endpoint.

```sh
metadata='{"purpose":"command","sessionId":"862a59ea-e5c4-467d-b82a-a9f1a15145a3","localeHint":"en-IN","processing":"local","participantAttestation":false,"externalProcessingConsent":false}'
curl -sS -i --form-string "metadata=$metadata" \
  --form 'audio=@fixtures/audio/clips/en-intent-today.ogg;type=audio/ogg' \
  http://localhost:3000/api/transcribe
```

Expect HTTP 200, `Cache-Control: no-store`, `source: "local"`, and a transcript with unknown speaker attribution. The sample is synthesized speech that exercises real audio decoding and model inference. A locale hint directs the model and leaves `localeDetected` unset. A consultation request must carry explicit all-participants attestation.

The request accepts up to 20 MiB of audio plus 64 KiB of multipart overhead. Decoded limits are 30 seconds for a command and 120 seconds for a consultation. The API deadline is 120 seconds. A native decoder or inference call may finish after that deadline, with the worker slot held until it returns.

### Observed on 30 Nov 2026

Windows host with an Intel Core Ultra 5 125H, Docker Engine 29.7.2, Linux amd64 containers, Python 3.12.6 and Node 22.20.0 for host tests. The API image was 322,923,162 bytes as reported by Docker. Build time was not measured as a separate baseline.

| Check | Result |
| --- | --- |
| Backend `python -m pytest -q -p no:cacheprovider` | 21 passed. Covers consent, malformed or oversized input, decoded length, silence, a missing model, timeout and overload, closing spooled files, and sanitized failures. Starlette reported its existing test-client deprecation warning. |
| Web `npm run lint`, `npm run typecheck`, `npm test` | Lint and types passed. 21 tests passed. |
| `docker compose -p sva-issue8 up --build -d --wait` | Both Linux production services healthy with no root `.env`. Only the web port was published. STT reported `ready` while TTS and extraction remained unavailable. |
| Same-origin production upload with an `Origin` header | English Ogg consultation returned 200 in 1.20 s. WebM and MP4 transcodes of the same English command clip returned 200 in 0.75 s and 0.77 s. All had local transcripts and unknown speaker attribution. A cross-origin upload and consultation without attestation both returned 403. |
| API image with `docker run --network none --read-only --tmpfs /tmp` | Two English clips returned 200 in 0.84 s and 1.04 s. The silence clip returned 422 `NO_SPEECH` in 0.03 s. ONNX telemetry was disabled before runtime initialization. |

These are single-run observations on synthetic audio. They verify the upload and inference paths. The native Windows Next.js build hit the existing `next.config.ts` path issue. The Linux Docker production build passed.

Live microphone capture and release gates T02–T04 remain separate. No fluent human Malayalam or Hindi recording was tested here. Earlier experiments found the base model produced unusable Indic output on several synthetic clips. See [fixture observations](../fixtures/audio/OBSERVATIONS.md) and [ONNX Runtime's telemetry settings](https://github.com/microsoft/onnxruntime/blob/main/docs/Privacy.md).

Malayalam, Hindi and code-mix fixture journey through the packaged API, with the live-run checklist: [indic-journey.md](indic-journey.md) (#32).
