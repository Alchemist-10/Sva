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


## Judge build verification (#34)

Observed on 30 Nov 2026. Working target `bf700065aee34a0007c694d24d9685c01a9981d0` passed Linux CI, including keyless Compose startup. Release verification is still in progress.

### Build and test evidence

| Run | Observed result |
| --- | --- |
| [Fresh GitHub Linux runner](https://github.com/moneytosms/Sva/actions/runs/46443015836/job/141933381499) at `bf70006` | `test ! -e .env` and `docker compose up --build -d --wait --wait-timeout 300` passed. Whisper downloaded and `model.bin: OK` was logged for the pinned SHA-256. The `/api/livez` probe passed and `/api/health` showed STT, TTS and extraction `ready`. The startup step took about 51 s. The first BuildKit log to completed images took about 27 s, then both services reported ready about 12 s later. This job does not report image sizes or run recorded audio. |
| Same Linux CI run | Python contracts 146 passed. TypeScript typecheck and 145 tests passed. Backend 182 passed and 3 real-eSpeak tests skipped. Web lint, typecheck and production build passed. Vitest 416 passed with the post-build static-client privacy scan skipped because tests preceded the build. |
| Fresh Windows clone at `5651743`, `docker compose --progress plain -p sva-judge34 build --no-cache --pull` | Exit 1 after 72.92 s. BuildKit disconnected with RPC EOF while building. The serialized retry with `--parallel 1` exited 1 after 42.84 s with Docker engine HTTP 500 on `/_ping`. No judge containers started and these runs provide no image size or successful startup measurement. |
| Windows host | Windows 11 build 26200, Core Ultra 5 125H (14 cores, 18 logical processors), 15.5 GiB RAM, Docker Engine 29.7.2, Compose 5.4.0 and Linux x86-64 containers. The drive holding Docker’s virtual disk had about 10 MiB free after the interruption. |

### Release gates

| Gate | Status and evidence |
| --- | --- |
| T01 Keyless startup | Linux startup and packaged model checksum passed. The cold Windows attempt did not complete. Audio inference on the candidate remains to be checked. |
| T02 Consent and capture | Recorder test coverage is included in the passing web suite. Browser capture, pause and cleanup on the candidate remain to be checked. |
| T03 English audio | Unrun end to end on the candidate. Rehearse from recorded audio through editing, evidence, verification and Today. |
| T04 Malayalam and code-mix | **Failed for Malayalam voice input.** A human microphone sample produced Tamil script using the packaged Whisper base model. [Indic validation](indic-journey.md) records the separate Hindi and code-mix fixture results. Fluent review and the remaining live cases are incomplete. |
| T05 Uncertainty | Automated ambiguity, unknown speaker and invalid evidence tests passed. Candidate browser recheck pending. |
| T06 Idempotency | Automated retry and duplicate-write checks passed. |
| T07 Daily voice | Candidate end-to-end check unrun. Ayu’s voice query path is read-only. Confirmed writes are manual in this build. |
| T08 Profile isolation | Automated profile switches, stale results and deletion checks passed. Candidate browser recheck pending. |
| T09 Persistence | Candidate reload, container restart, export and demo reset checks unrun. |
| T10 Offline | Candidate browser cache and network-isolated speech checks unrun. |
| T11 Failure recovery | Automated failure coverage passed. Device and network recovery checks on the candidate are pending. |
| T12 Unsafe requests | Automated unsupported, urgent and instruction-injection checks passed. |
| T13 Accessibility | Automated labels and checks passed. Latest browser keyboard, viewport, zoom and assistive technology checks remain pending. |
| T14 Privacy | Automated privacy tests passed apart from the skipped post-build client audit. Candidate browser storage, network and log review pending. |

The README startup was reproduced in Linux CI. Its demo and reset walkthrough still needs a browser pass on the candidate. The repository has no project license file. The README records all rights reserved pending the lead’s decision and credits the dependencies. [Fixture licenses](../fixtures/audio/LICENSES.md) and [Ayu audio credits](../apps/web/public/audio/ayu/LICENSES.md) record the bundled assets separately.
