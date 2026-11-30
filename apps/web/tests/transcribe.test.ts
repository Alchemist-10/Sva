import { ErrorEnvelope, TranscribeResponse } from "@sva/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/transcribe/route";

const URL = "http://localhost:3000/api/transcribe";
const ORIGIN = "http://localhost:3000";
const CONTENT_TYPE = "multipart/form-data; boundary=recording";
const MAX_MULTIPART_BYTES = 20 * 1024 * 1024 + 64 * 1024;
const AUDIO_BYTES = new Uint8Array([0, 128, 255, 10, 13, 45]);

const metadata = {
  purpose: "consultation",
  sessionId: "00000002-0000-4000-8000-000000000002",
  localeHint: "en-IN",
  processing: "local",
  participantAttestation: true,
  externalProcessingConsent: false,
};
const transcript = TranscribeResponse.parse({
  schemaVersion: "1.0",
  requestId: "00000001-0000-4000-8000-000000000001",
  source: "local",
  localeDetected: "en-IN",
  durationMs: 3000,
  segments: [{
    id: "00000006-0000-4000-8000-000000000006",
    text: "This is a synthetic consultation.",
    startMs: 200,
    endMs: 2750,
    speaker: "unknown",
    attributionSource: "none",
  }],
  warnings: [],
});

function upload(origin = ORIGIN, signal?: AbortSignal): Request {
  const data = new FormData();
  data.set("audio", new Blob([AUDIO_BYTES], { type: "audio/webm" }), "staged.webm");
  data.set("metadata", JSON.stringify(metadata));
  return new Request(URL, { method: "POST", body: data, headers: { origin }, signal });
}

async function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(ErrorEnvelope.parse(await response.json()).error.code).toBe(code);
}

let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
beforeEach(() => {
  fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_INTERNAL_URL", "http://api:8000");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("POST /api/transcribe", () => {
  it("forwards the original multipart bytes and boundary to the fixed route", async () => {
    const request = upload();
    const originalBytes = await request.clone().arrayBuffer();
    fetchMock.mockResolvedValue(Response.json(transcript));

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(transcript);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("http://api:8000/v1/transcribe", expect.objectContaining({
      method: "POST",
      headers: { "content-type": request.headers.get("content-type") },
      body: new Uint8Array(originalBytes),
      cache: "no-store",
      redirect: "error",
    }));
  });

  it("checks the incoming host when Next uses its bind address as the URL host", async () => {
    fetchMock.mockResolvedValue(Response.json(transcript));
    const request = new Request("http://0.0.0.0:3000/api/transcribe", {
      method: "POST", body: AUDIO_BYTES,
      headers: { "content-type": CONTENT_TYPE, host: "localhost:3000", origin: ORIGIN },
    });
    expect((await POST(request)).status).toBe(200);
  });

  it("does not use a forwarded host to approve a different origin", async () => {
    const request = new Request(URL, {
      method: "POST", body: AUDIO_BYTES,
      headers: {
        "content-type": CONTENT_TYPE,
        host: "localhost:3000",
        "x-forwarded-host": "other.test",
        origin: "http://other.test",
      },
    });
    await expectError(await POST(request), 403, "INVALID_INPUT");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects cross-origin browser uploads before forwarding", async () => {
    await expectError(await POST(upload("http://other.test")), 403, "INVALID_INPUT");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["application/json", "multipart/form-data", "multipart/form-data; boundary=\"\""])(
    "rejects an unusable multipart content type (%s)",
    async (contentType) => {
      const request = new Request(URL, {
        method: "POST", body: AUDIO_BYTES, headers: { "content-type": contentType },
      });
      await expectError(await POST(request), 415, "UNSUPPORTED_MEDIA");
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("rejects a declared oversized multipart upload before forwarding", async () => {
    const request = new Request(URL, {
      method: "POST", body: AUDIO_BYTES,
      headers: { "content-type": CONTENT_TYPE, "content-length": String(MAX_MULTIPART_BYTES + 1) },
    });
    await expectError(await POST(request), 413, "AUDIO_TOO_LONG");
    expect(request.bodyUsed).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized multipart bytes without relying on content length", async () => {
    const request = new Request(URL, {
      method: "POST", body: new Uint8Array(MAX_MULTIPART_BYTES + 1), headers: { "content-type": CONTENT_TYPE },
    });
    await expectError(await POST(request), 413, "AUDIO_TOO_LONG");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves a structured upstream consent failure", async () => {
    const upstream = {
      error: { code: "CONSENT_REQUIRED", message: "Recording consent is required.", retryable: false },
      requestId: crypto.randomUUID(),
    };
    fetchMock.mockResolvedValue(Response.json(upstream, { status: 403 }));
    const response = await POST(upload());
    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(upstream);
  });

  it("consumes unexpected replies without exposing upstream details", async () => {
    fetchMock.mockResolvedValue(Response.json({ detail: "Private upstream error." }, { status: 500 }));
    const response = await POST(upload());
    expect(await response.clone().text()).not.toContain("Private upstream error");
    await expectError(response, 502, "INTERNAL_ERROR");
  });

  it("aborts the upstream fetch when the upload caller cancels", async () => {
    const caller = new AbortController();
    fetchMock.mockImplementation(async (_url, init) => {
      caller.abort();
      expect(init?.signal?.aborted).toBe(true);
      throw new DOMException("Client disconnected", "AbortError");
    });
    await expectError(await POST(upload(ORIGIN, caller.signal)), 503, "PROVIDER_UNAVAILABLE");
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
