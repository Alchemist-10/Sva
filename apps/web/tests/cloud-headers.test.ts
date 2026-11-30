import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as speak } from "../app/api/speak/route";
import { POST as transcribe } from "../app/api/transcribe/route";

const ORIGIN = "http://localhost:3000";
const wav = () => {
  const b = new Uint8Array(200);
  b.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0);
  b.set([..."WAVE"].map((c) => c.charCodeAt(0)), 8);
  return b;
};

const speakReq = (headers: Record<string, string> = {}) =>
  new Request("http://0.0.0.0:3000/api/speak", {
    method: "POST",
    body: JSON.stringify({ text: "Hello.", locale: "en-IN" }),
    headers: { "content-type": "application/json", origin: ORIGIN, host: "localhost:3000", ...headers },
  });

const transcribeReq = (headers: Record<string, string> = {}) => {
  const data = new FormData();
  data.set("audio", new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" }), "a.webm");
  data.set("metadata", "{}");
  return new Request("http://localhost:3000/api/transcribe", { method: "POST", body: data, headers: { origin: ORIGIN, ...headers } });
};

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

const upstreamHeaders = () => (fetchMock.mock.calls[0][1] as RequestInit).headers as Record<string, string>;

describe("speak proxy cloud headers", () => {
  it("forwards the key and exact consent, and passes the voice label back", async () => {
    fetchMock.mockResolvedValue(new Response(wav(), { headers: { "content-type": "audio/wav", "x-sva-voice": "sarvam" } }));
    const r = await speak(speakReq({ "x-sarvam-key": "sk-test-1", "x-sva-external-consent": "true" }));
    expect(r.status).toBe(200);
    expect(r.headers.get("x-sva-voice")).toBe("sarvam");
    expect(upstreamHeaders()).toMatchObject({ "X-Sarvam-Key": "sk-test-1", "X-Sva-External-Consent": "true" });
  });

  it("forwards no cloud headers without them, and drops consent that is not exactly true", async () => {
    fetchMock.mockResolvedValue(new Response(wav(), { headers: { "content-type": "audio/wav", "x-sva-voice": "something-else" } }));
    const r = await speak(speakReq({ "x-sva-external-consent": "yes" }));
    expect(r.headers.get("x-sva-voice")).toBeNull();
    expect(upstreamHeaders()).toEqual({ "content-type": "application/json" });
  });

  it("rejects a malformed key before calling the API", async () => {
    const r = await speak(speakReq({ "x-sarvam-key": "badékey" }));
    expect(r.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("transcribe proxy cloud headers", () => {
  it("forwards a valid key and exact consent", async () => {
    fetchMock.mockResolvedValue(Response.json({ nope: true }));
    await transcribe(transcribeReq({ "x-sarvam-key": "sk-test-2", "x-sva-external-consent": "true" }));
    expect(upstreamHeaders()).toMatchObject({ "X-Sarvam-Key": "sk-test-2", "X-Sva-External-Consent": "true" });
  });

  it("rejects a key longer than 200 characters without calling the API", async () => {
    const r = await transcribe(transcribeReq({ "x-sarvam-key": "k".repeat(201) }));
    expect(r.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
