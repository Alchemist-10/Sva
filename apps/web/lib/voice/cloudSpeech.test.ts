import { afterEach, describe, expect, it, vi } from "vitest";
import { cloudAvailable, readCloudSpeech, writeCloudSpeech } from "./cloudSpeech";

afterEach(() => writeCloudSpeech(false));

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
});
