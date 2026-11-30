import { describe, expect, it, vi } from "vitest";
import { type AudioLike, type PlayerState, SpeechPlayer } from "../lib/voice/player";

class FakeAudio implements AudioLike {
  src = "";
  onended: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event | string) => void) | null = null;
  paused = true;
  constructor(private readonly playImpl: () => Promise<void>) {}
  play() {
    return this.playImpl().then(() => {
      this.paused = false;
    });
  }
  pause() {
    this.paused = true;
  }
}

const wavResponse = () => new Response(new Uint8Array([82, 73, 70, 70]), { headers: { "content-type": "audio/wav" } });

function setup(play: () => Promise<void> = () => Promise.resolve(), lookup?: (t: string, l: string) => string | null) {
  const states: [PlayerState, string | undefined][] = [];
  const audios: FakeAudio[] = [];
  const revoked: string[] = [];
  let n = 0;
  const fetchMock = vi.fn<typeof fetch>();
  const voices: string[] = [];
  const p = new SpeechPlayer({
    fetch: fetchMock,
    lookup,
    onVoice: (v) => voices.push(v),
    createAudio: () => {
      const a = new FakeAudio(play);
      audios.push(a);
      return a;
    },
    createUrl: () => `blob:${++n}`,
    revokeUrl: (u) => revoked.push(u),
    onState: (s, m) => states.push([s, m]),
  });
  return { p, states, audios, revoked, fetchMock, voices, last: () => states.at(-1)?.[0] };
}

describe("SpeechPlayer", () => {
  it("fetches, plays, and cleans up when playback ends", async () => {
    const t = setup();
    t.fetchMock.mockResolvedValue(wavResponse());
    await t.p.speak("Hello", "en-IN");
    expect(t.states.map((s) => s[0])).toEqual(["loading", "playing"]);
    expect(JSON.parse(t.fetchMock.mock.calls[0][1]!.body as string)).toEqual({ text: "Hello", locale: "en-IN" });
    t.audios[0].onended!(new Event("ended"));
    expect(t.last()).toBe("idle");
    expect(t.revoked).toEqual(["blob:1"]);
  });

  it("replays the same text from cache without another request", async () => {
    const t = setup();
    t.fetchMock.mockResolvedValue(wavResponse());
    await t.p.speak("Hello", "en-IN");
    t.audios[0].onended!(new Event("ended"));
    await t.p.speak("Hello", "en-IN");
    expect(t.fetchMock).toHaveBeenCalledTimes(1);
    expect(t.last()).toBe("playing");
    await t.p.speak("Hello", "hi-IN");
    expect(t.fetchMock).toHaveBeenCalledTimes(2);
  });

  it("stop pauses audio, revokes the URL and returns to idle", async () => {
    const t = setup();
    t.fetchMock.mockResolvedValue(wavResponse());
    await t.p.speak("Hello", "en-IN");
    t.p.stop();
    expect(t.audios[0].paused).toBe(true);
    expect(t.audios[0].onended).toBeNull();
    expect(t.revoked).toEqual(["blob:1"]);
    expect(t.last()).toBe("idle");
  });

  it("drops a late response after stop", async () => {
    const t = setup();
    let resolve!: (r: Response) => void;
    t.fetchMock.mockImplementation((_, init) => {
      init!.signal!.addEventListener("abort", () => {});
      return new Promise((r) => (resolve = r));
    });
    const pending = t.p.speak("Hello", "en-IN");
    t.p.stop();
    resolve(wavResponse());
    await pending;
    expect(t.audios).toHaveLength(0);
    expect(t.last()).toBe("idle");
    expect(t.fetchMock.mock.calls[0][1]!.signal!.aborted).toBe(true);
  });

  it("drops a late response when the session is invalidated (profile switch)", async () => {
    const t = setup();
    const session = new AbortController();
    let resolve!: (r: Response) => void;
    t.fetchMock.mockImplementation(() => new Promise((r) => (resolve = r)));
    const pending = t.p.speak("Hello", "en-IN", session.signal);
    session.abort("profile_switch");
    resolve(wavResponse());
    await pending;
    expect(t.audios).toHaveLength(0);
    expect(t.states.map((s) => s[0])).toEqual(["loading", "idle"]);
  });

  it("a newer request supersedes an older one", async () => {
    const t = setup();
    const resolvers: ((r: Response) => void)[] = [];
    t.fetchMock.mockImplementation(() => new Promise((r) => resolvers.push(r)));
    const first = t.p.speak("One", "en-IN");
    const second = t.p.speak("Two", "en-IN");
    resolvers[1](wavResponse());
    resolvers[0](wavResponse());
    await Promise.all([first, second]);
    expect(t.audios).toHaveLength(1);
    expect(t.last()).toBe("playing");
  });

  it("recovers from blocked autoplay with resume()", async () => {
    let allow = false;
    const t = setup(() => (allow ? Promise.resolve() : Promise.reject(new DOMException("blocked", "NotAllowedError"))));
    t.fetchMock.mockResolvedValue(wavResponse());
    await t.p.speak("Hello", "en-IN");
    expect(t.states.at(-1)).toEqual(["blocked", "Your browser blocked playback. Press Play to hear Ayu."]);
    allow = true;
    await t.p.resume();
    expect(t.last()).toBe("playing");
    expect(t.audios).toHaveLength(1);
  });

  it("shows the server's error message, or a generic one", async () => {
    const t = setup();
    const env = { error: { code: "PROVIDER_UNAVAILABLE", message: "Local speech is unavailable.", retryable: true }, requestId: crypto.randomUUID() };
    t.fetchMock.mockResolvedValueOnce(Response.json(env, { status: 503 }));
    await t.p.speak("Hello", "en-IN");
    expect(t.states.at(-1)).toEqual(["error", "Local speech is unavailable."]);
    t.fetchMock.mockRejectedValueOnce(new TypeError("network"));
    await t.p.speak("Hello", "en-IN");
    expect(t.states.at(-1)?.[0]).toBe("error");
    expect(t.audios).toHaveLength(0);
  });

  it("decode failure during playback ends in error and cleans up", async () => {
    const t = setup();
    t.fetchMock.mockResolvedValue(wavResponse());
    await t.p.speak("Hello", "en-IN");
    t.audios[0].onerror!(new Event("error"));
    expect(t.last()).toBe("error");
    expect(t.revoked).toEqual(["blob:1"]);
  });

  it("plays pre-rendered audio for a known phrase without calling the speech API", async () => {
    const t = setup(undefined, (text, l) => (text === "Hello" && l === "ml-IN" ? "/audio/ayu/welcome.ml-IN.wav" : null));
    t.fetchMock.mockResolvedValue(wavResponse());
    await t.p.speak("Hello", "ml-IN");
    expect(t.fetchMock).toHaveBeenCalledTimes(1);
    expect(t.fetchMock.mock.calls[0][0]).toBe("/audio/ayu/welcome.ml-IN.wav");
    expect(t.voices).toEqual(["prerendered"]);
    expect(t.last()).toBe("playing");
    t.audios[0].onended!(new Event("ended"));
    await t.p.speak("Hello", "ml-IN");
    expect(t.fetchMock).toHaveBeenCalledTimes(1);
    expect(t.voices).toEqual(["prerendered", "prerendered"]);
  });

  it("falls back to eSpeak when the pre-rendered file is missing", async () => {
    const t = setup(undefined, () => "/audio/ayu/missing.wav");
    t.fetchMock.mockResolvedValueOnce(new Response("not found", { status: 404, headers: { "content-type": "text/html" } }));
    t.fetchMock.mockResolvedValueOnce(wavResponse());
    await t.p.speak("Hello", "en-IN");
    expect(t.fetchMock.mock.calls.map((c) => c[0])).toEqual(["/audio/ayu/missing.wav", "/api/speak"]);
    expect(t.voices).toEqual(["espeak"]);
    expect(t.last()).toBe("playing");
  });

  it("drops a late pre-rendered response after a profile switch", async () => {
    const t = setup(undefined, () => "/audio/ayu/welcome.ml-IN.wav");
    const session = new AbortController();
    let resolve!: (r: Response) => void;
    t.fetchMock.mockImplementation(() => new Promise((r) => (resolve = r)));
    const pending = t.p.speak("Hello", "ml-IN", session.signal);
    session.abort("profile_switch");
    resolve(wavResponse());
    await pending;
    expect(t.audios).toHaveLength(0);
    expect(t.fetchMock).toHaveBeenCalledTimes(1);
  });
});
