# Transcription proxy

Follow the [web instructions](../../../AGENTS.md), [SPEC.md](../../../../../SPEC.md) and [shared speech contract](../../../../../contracts/AGENTS.md).

- Browser callers send same-origin `POST /api/transcribe` with an `audio` file and a `metadata` field containing JSON that follows `TranscribeMetadata`. When sending a browser `FormData` object, let the browser set the multipart content type and boundary.
- Forward the original bounded bytes and content type only to `/v1/transcribe`. The private API validates consent, the 20 MiB audio limit, decoded duration and actual media. Keep the proxy deadline slightly longer than the API deadline.
- Validate replies with `TranscribeResponse`. Keep success and errors `no-store` and keep multipart payloads and transcripts out of logs.
- From `apps/web`, run `npm test -- tests/transcribe.test.ts tests/proxy.test.ts`.
