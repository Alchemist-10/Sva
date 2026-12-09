import { describe, expect, it, vi } from "vitest";
import { askCopy } from "../lib/ayu/answer";
import { sourceLabel } from "../components/consultation/labels";
import { type AudioLike, SpeechPlayer, type Voice } from "../lib/voice/player";

const wav = () => {
  const b = new Uint8Array(200);
  b.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0);
  b.set([..."WAVE"].map((c) => c.charCodeAt(0)), 8);
  return new Blob([b], { type: "audio/wav" });
};

function player(speechHeaders?: () => Record<string, string>, fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response())) {
  const voices: Voice[] = [];
  const audio: AudioLike = { src: "", onended: null, onerror: null, play: async () => {}, pause: () => {} };
  const p = new SpeechPlayer({
    fetch: fetchMock as unknown as typeof fetch,
    createAudio: () => audio,
    createUrl: () => "blob:x",
    revokeUrl: () => {},
    onState: () => {},
    onVoice: (v) => voices.push(v),
    speechHeaders,
  });
  return { p, voices };
}

describe("speech request headers", () => {
  it("replays local audio after cloud consent is turned off", async () => {
    let consent = true;
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => new Response(wav(), {
      headers: { "content-type": "audio/wav", "x-sva-voice": new Headers(init?.headers).has("X-Sva-External-Consent") ? "sarvam" : "espeak" },
    }));
    const { p, voices } = player((): Record<string, string> => consent ? { "X-Sva-External-Consent": "true" } : {}, fetchMock);
    await p.speak("Hello.", "en-IN");
    consent = false;
    await p.speak("Hello.", "en-IN");
    expect(voices).toEqual(["sarvam", "espeak"]);
  });

  it("sends the consent and key headers only when the provider supplies them", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(wav(), { headers: { "content-type": "audio/wav", "x-sva-voice": "sarvam" } }));
    const cloud = player(() => ({ "X-Sva-External-Consent": "true", "X-Sarvam-Key": "sk-1" }), fetchMock);
    await cloud.p.speak("Hello.", "en-IN");
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
      "content-type": "application/json",
      "X-Sva-External-Consent": "true",
      "X-Sarvam-Key": "sk-1",
    });
    expect(cloud.voices).toEqual(["sarvam"]);

    const off = vi.fn(async (_url: string, _init?: RequestInit) => new Response(wav(), { headers: { "content-type": "audio/wav" } }));
    const local = player(() => ({}), off);
    await local.p.speak("Hello.", "en-IN");
    expect(off.mock.calls[0][1]?.headers).toEqual({ "content-type": "application/json" });
    expect(local.voices).toEqual(["espeak"]);
  });
});

describe("localized Ask Ayu copy", () => {
  it("has English, Malayalam and Hindi lines, and fills in the length limit", () => {
    for (const locale of ["en-IN", "ml-IN", "hi-IN"] as const) {
      const c = askCopy(locale);
      for (const line of [c.gone, c.failed, c.readFailed, c.tooLong(500)]) expect(line.length).toBeGreaterThan(0);
      expect(c.tooLong(500)).toContain("500");
    }
    expect(askCopy("ml-IN").failed).not.toBe(askCopy("en-IN").failed);
    expect(askCopy("hi-IN").gone).not.toBe(askCopy("en-IN").gone);
  });
});

describe("transcript source label", () => {
  it("names Sarvam for cloud transcripts", () => {
    expect(sourceLabel({ source: "cloud" })).toBe("Recording, transcribed by Sarvam (cloud)");
    expect(sourceLabel({ source: "local" })).toBe("Recording, transcribed by Sva");
  });
});
