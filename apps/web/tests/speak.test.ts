import { ErrorEnvelope } from "@sva/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/speak/route";

const wav = () => {
  const b = new Uint8Array(200);
  b.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0);
  b.set([..."WAVE"].map((c) => c.charCodeAt(0)), 8);
  return b;
};
const req = (body: string, headers: Record<string, string> = {}) =>
  new Request("http://0.0.0.0:3000/api/speak", {
    method: "POST",
    body,
    headers: { "content-type": "application/json", host: "localhost:3000", ...headers },
  });
const ok = JSON.stringify({ text: "Hello, I am Ayu.", locale: "ml-IN" });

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

describe("POST /api/speak", () => {
  it("forwards a valid request and returns WAV with no-store", async () => {
    fetchMock.mockResolvedValue(new Response(wav(), { headers: { "content-type": "audio/wav" } }));
    const r = await POST(req(ok, { origin: "http://localhost:3000" }));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("audio/wav");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(wav());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api:8000/v1/speak");
    expect(JSON.parse(init.body)).toEqual({ text: "Hello, I am Ayu.", locale: "ml-IN" });
  });

  it("rejects cross-origin, invalid and oversized requests without calling the API", async () => {
    expect((await POST(req(ok, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await POST(req('{"text":"","locale":"en-IN"}'))).status).toBe(422);
    expect((await POST(req('{"text":"hi","locale":"ta-IN"}'))).status).toBe(422);
    expect((await POST(req('{"text":"hi","locale":"en-IN","voice":"x"}'))).status).toBe(422);
    expect((await POST(req("not json"))).status).toBe(422);
    expect((await POST(req(JSON.stringify({ text: "x".repeat(5000), locale: "en-IN" })))).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes through a contract error and hides anything else", async () => {
    const env = { error: { code: "BUSY", message: "Ayu is already speaking.", retryable: true }, requestId: crypto.randomUUID() };
    fetchMock.mockResolvedValueOnce(Response.json(env, { status: 429 }));
    const busy = await POST(req(ok));
    expect(busy.status).toBe(429);
    expect(await busy.json()).toEqual(env);

    fetchMock.mockResolvedValueOnce(new Response("Traceback: /src/app secret", { status: 500 }));
    const crash = await POST(req(ok));
    expect(crash.status).toBe(502);
    expect(await crash.text()).not.toContain("secret");

    fetchMock.mockResolvedValueOnce(new Response("not a wav at all, definitely not", { headers: { "content-type": "audio/wav" } }));
    expect((await POST(req(ok))).status).toBe(502);
  });

  it("maps an unreachable API to PROVIDER_UNAVAILABLE", async () => {
    fetchMock.mockRejectedValue(new TypeError("connect ECONNREFUSED 10.0.0.2:8000"));
    const r = await POST(req(ok));
    expect(r.status).toBe(503);
    const env = ErrorEnvelope.parse(await r.json());
    expect(env.error.code).toBe("PROVIDER_UNAVAILABLE");
    expect(JSON.stringify(env)).not.toContain("10.0.0.2");
  });
});
