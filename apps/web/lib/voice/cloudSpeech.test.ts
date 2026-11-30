import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cloudAvailable,
  cloudSpeechActive,
  cloudSpeechHeaders,
  readCloudSpeech,
  readSarvamKey,
  sarvamKeyHeaders,
  writeCloudSpeech,
  writeSarvamKey,
} from "./cloudSpeech";

const allowed = (async () => Response.json(caps(true))) as unknown as typeof fetch;

afterEach(async () => {
  writeCloudSpeech(false);
  writeSarvamKey("");
  await cloudAvailable((async () => Response.json(caps(false))) as unknown as typeof fetch);
});

describe("cloud speech preference", () => {
  it("is off by default and follows the toggle in memory only", () => {
    expect(readCloudSpeech()).toBe(false);
    writeCloudSpeech(true);
    expect(readCloudSpeech()).toBe(true);
    writeCloudSpeech(false);
    expect(readCloudSpeech()).toBe(false);
  });
});

const caps = (externalProvidersAllowed: boolean) => ({
  schemaVersion: "1.0",
  stt: { status: { provider: "faster-whisper", mode: "local", state: "ready" }, locales: ["en-IN"] },
  tts: { status: { provider: "espeak-ng", mode: "local", state: "ready" }, locales: ["en-IN"] },
  extraction: { provider: "rules", mode: "local", state: "ready" },
  fixturesAvailable: true,
  externalProvidersAllowed,
  limits: { maxUploadBytes: 1024, maxConsultationSeconds: 120, maxCommandSeconds: 30, maxSpeakChars: 500 },
});

describe("cloudAvailable", () => {
  it("follows externalProvidersAllowed from /api/capabilities", async () => {
    const fetcher = vi.fn(async () => Response.json(caps(true)));
    await expect(cloudAvailable(fetcher as unknown as typeof fetch)).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledWith("/api/capabilities", expect.objectContaining({ cache: "no-store" }));
    await expect(cloudAvailable((async () => Response.json(caps(false))) as unknown as typeof fetch)).resolves.toBe(false);
  });

  it("is false when the request fails or the reply is invalid", async () => {
    const down = (async () => {
      throw new TypeError("down");
    }) as unknown as typeof fetch;
    await expect(cloudAvailable(down)).resolves.toBe(false);
    await expect(cloudAvailable((async () => Response.json({ nope: true })) as unknown as typeof fetch)).resolves.toBe(false);
  });

  it("keeps the last server state when the check is aborted", async () => {
    await cloudAvailable(allowed);
    writeCloudSpeech(true);
    const ctl = new AbortController();
    ctl.abort();
    await cloudAvailable(((async () => {
      throw new DOMException("aborted", "AbortError");
    }) as unknown) as typeof fetch, ctl.signal);
    expect(cloudSpeechActive()).toBe(true);
  });
});

describe("cloud speech headers", () => {
  it("sends consent only when the switch is on and the server allows external providers", async () => {
    expect(cloudSpeechHeaders()).toEqual({});
    await cloudAvailable(allowed);
    expect(cloudSpeechHeaders()).toEqual({});
    writeCloudSpeech(true);
    expect(cloudSpeechHeaders()).toEqual({ "X-Sva-External-Consent": "true" });
    writeCloudSpeech(false);
    expect(cloudSpeechHeaders()).toEqual({});
  });

  it("adds the key only when one is set", async () => {
    await cloudAvailable(allowed);
    writeCloudSpeech(true);
    expect(sarvamKeyHeaders()).toEqual({});
    writeSarvamKey("sk-test-1");
    expect(cloudSpeechHeaders()).toEqual({ "X-Sva-External-Consent": "true", "X-Sarvam-Key": "sk-test-1" });
  });
});

describe("Sarvam key in memory", () => {
  it("accepts printable ASCII up to 200 characters and clears on empty", () => {
    expect(writeSarvamKey("  sk-abc  ")).toBe(true);
    expect(readSarvamKey()).toBe("sk-abc");
    expect(writeSarvamKey("x".repeat(200))).toBe(true);
    expect(writeSarvamKey("x".repeat(201))).toBe(false);
    expect(writeSarvamKey("bad\nkey")).toBe(false);
    expect(writeSarvamKey("कुंजी")).toBe(false);
    expect(readSarvamKey()).toBe("x".repeat(200));
    expect(writeSarvamKey("")).toBe(true);
    expect(readSarvamKey()).toBe("");
  });
});
