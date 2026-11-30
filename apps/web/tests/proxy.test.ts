import { ErrorEnvelope, Health } from "@sva/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxyJson, readBoundedBody } from "../lib/proxy";

const health = {
  schemaVersion: "1.0",
  status: "unavailable",
  stt: { provider: "faster-whisper", mode: "local", state: "unavailable" },
  tts: { provider: "espeak-ng", mode: "local", state: "unavailable" },
  extraction: { provider: "rules", mode: "local", state: "unavailable" },
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const up = { path: "/health" as const, okStatuses: [200, 503] };

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_INTERNAL_URL", "http://api:8000");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const envelope = async (r: Response) => ErrorEnvelope.parse(await r.json());

describe("proxyJson", () => {
  it("passes through a valid not-ready health report with its status", async () => {
    fetchMock.mockResolvedValue(json(health, 503));
    const r = await proxyJson(Health, up);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual(health);
    expect(fetchMock.mock.calls[0][0]).toBe("http://api:8000/health");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("maps an unreachable API to PROVIDER_UNAVAILABLE without detail", async () => {
    fetchMock.mockRejectedValue(new TypeError("connect ECONNREFUSED 10.0.0.2:8000"));
    const r = await proxyJson(Health, up);
    expect(r.status).toBe(503);
    const e = await envelope(r);
    expect(e.error.code).toBe("PROVIDER_UNAVAILABLE");
    expect(JSON.stringify(e)).not.toContain("ECONNREFUSED");
  });

  it("maps a timeout to PROVIDER_TIMEOUT", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    const r = await proxyJson(Health, up);
    expect(r.status).toBe(504);
    expect((await envelope(r)).error.code).toBe("PROVIDER_TIMEOUT");
  });

  it("rejects a reply that breaks the contract", async () => {
    fetchMock.mockResolvedValue(json({ ...health, status: "ready" }));
    const r = await proxyJson(Health, up);
    expect(r.status).toBe(502);
    expect((await envelope(r)).error.code).toBe("INTERNAL_ERROR");
  });

  it("rejects non-JSON and oversized replies", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>Traceback</html>", { status: 200 }));
    expect((await proxyJson(Health, up)).status).toBe(502);
    fetchMock.mockResolvedValueOnce(new Response("x".repeat(300 * 1024), { status: 200 }));
    expect((await proxyJson(Health, up)).status).toBe(502);
  });

  it("forwards a contract error envelope from the API", async () => {
    const err = { error: { code: "BUSY", message: "Try again shortly.", retryable: true }, requestId: crypto.randomUUID() };
    fetchMock.mockResolvedValue(json(err, 429));
    const r = await proxyJson(Health, up);
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual(err);
  });
});

describe("readBoundedBody", () => {
  const req = (body: BodyInit, headers: Record<string, string> = {}) =>
    new Request("http://localhost:3000/api/x", { method: "POST", body, headers });

  it("returns exact bytes for binary bodies", async () => {
    const bytes = new Uint8Array([0, 255, 128, 10, 13, 0xc3]);
    const out = await readBoundedBody(req(bytes), 1024);
    expect(out).toBeInstanceOf(Uint8Array);
    expect(Array.from(out as Uint8Array)).toEqual(Array.from(bytes));
  });

  it("rejects bodies over the cap", async () => {
    const out = await readBoundedBody(req(new Uint8Array(2048)), 1024);
    expect((out as Response).status).toBe(413);
  });

  it("rejects cross-origin requests", async () => {
    const out = await readBoundedBody(req("x", { origin: "https://evil.example" }), 1024);
    expect((out as Response).status).toBe(403);
  });
});
