import { TranscribeMetadata } from "@sva/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { writeSarvamKey } from "../lib/voice/cloudSpeech";
import { SessionManager } from "../lib/session/session";
import {
  attachLifecycle,
  COMMAND,
  COMMAND_LIMIT_MS,
  ConsultationRecorder,
  type Deps,
  draftFromTranscript,
  LIMIT_MS,
  type Mode,
  type RecorderLike,
  STOP_MARGIN_MS,
} from "../lib/voice/recorder";

const MIME = "audio/ogg;codecs=opus";
const CAPTURE_ID = "00000009-0000-4000-8000-000000000009";
const transcript = {
  schemaVersion: "1.0",
  requestId: "00000001-0000-4000-8000-000000000001",
  source: "local",
  localeDetected: null,
  durationMs: 3000,
  segments: [
    { id: "00000006-0000-4000-8000-000000000006", text: " Take one tablet after breakfast.", startMs: 0, endMs: 2500, speaker: "unknown", attributionSource: "none" },
  ],
  warnings: [],
};
const envelope = (code: string, retryable: boolean) => ({ error: { code, message: "x", retryable }, requestId: "00000002-0000-4000-8000-000000000002" });

class FakeRecorder implements RecorderLike {
  state: "inactive" | "recording" | "paused" = "inactive";
  ondataavailable: RecorderLike["ondataavailable"] = null;
  onstop: RecorderLike["onstop"] = null;
  onerror: RecorderLike["onerror"] = null;
  constructor(readonly mimeType: string) {}
  start() {
    this.state = "recording";
  }
  pause() {
    this.state = "paused";
  }
  resume() {
    this.state = "recording";
  }
  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3])], { type: this.mimeType }) } as BlobEvent);
    this.onstop?.(new Event("stop"));
  }
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
}

function setup(opts: { media?: () => Promise<MediaStream>; mime?: string; current?: () => boolean; mode?: Mode; cloud?: () => boolean } = {}) {
  const m = new SessionManager("a");
  const session = m.current();
  let t = 0;
  let timers: { at: number; fn: () => void; live: boolean }[] = [];
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
  const stream = { getTracks: () => tracks } as unknown as MediaStream;
  const recorders: FakeRecorder[] = [];
  const replies: ReturnType<typeof deferred<Response>>[] = [];
  const fetchMock = vi.fn<typeof fetch>(() => {
    const d = deferred<Response>();
    replies.push(d);
    return d.promise;
  });
  const deps: Deps = {
    getUserMedia: vi.fn(opts.media ?? (async () => stream)),
    createRecorder: vi.fn(() => {
      const r = new FakeRecorder(opts.mime ?? MIME);
      recorders.push(r);
      return r;
    }),
    fetch: fetchMock,
    now: () => t,
    setTimer: (fn, ms) => {
      const e = { at: t + ms, fn, live: true };
      timers.push(e);
      return () => {
        e.live = false;
      };
    },
    uuid: () => CAPTURE_ID,
  };
  const rec = new ConsultationRecorder(session, (s) => m.isCurrent(s) && (opts.current?.() ?? true), "en-IN", deps, opts.mode, opts.cloud);
  const advance = (ms: number) => {
    t += ms;
    const due = timers.filter((x) => x.live && x.at <= t);
    timers = timers.filter((x) => !due.includes(x));
    for (const x of due) x.fn();
  };
  const tracksStopped = () => tracks.every((x) => x.stop.mock.calls.length > 0);
  const recording = async () => {
    rec.begin();
    rec.attest(true);
    await rec.start();
  };
  return { m, rec, deps, fetchMock, replies, recorders, tracks, advance, tracksStopped, recording };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("ConsultationRecorder", () => {
  it("never requests the microphone before the all-participants attestation", async () => {
    const { rec, deps } = setup();
    await rec.start();
    rec.begin();
    expect(rec.snapshot()).toMatchObject({ phase: "attesting", attested: false });
    await rec.start();
    expect(deps.getUserMedia).not.toHaveBeenCalled();
    rec.attest(true);
    rec.attest(false);
    await rec.start();
    expect(deps.getUserMedia).not.toHaveBeenCalled();
    rec.attest(true);
    await rec.start();
    expect(deps.getUserMedia).toHaveBeenCalledOnce();
    expect(deps.getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ video: false }));
    expect(rec.snapshot().phase).toBe("listening");
  });

  it("reports a permission denial without leaving a recorder or stream running", async () => {
    const { rec, deps, recording } = setup({ media: () => Promise.reject(new DOMException("blocked", "NotAllowedError")) });
    await recording();
    expect(rec.snapshot()).toMatchObject({ phase: "error", failure: "denied", canRetry: false });
    expect(deps.createRecorder).not.toHaveBeenCalled();
    rec.begin();
    expect(rec.snapshot()).toMatchObject({ phase: "attesting", attested: false });
  });

  it("stops the tracks of a stream granted after the user cancelled the permission prompt", async () => {
    const d = deferred<MediaStream>();
    const { rec, deps, tracks, tracksStopped } = setup({ media: () => d.promise });
    rec.begin();
    rec.attest(true);
    const starting = rec.start();
    expect(rec.snapshot().phase).toBe("requesting");
    rec.cancel();
    d.resolve({ getTracks: () => tracks } as unknown as MediaStream);
    await starting;
    expect(tracksStopped()).toBe(true);
    expect(deps.createRecorder).not.toHaveBeenCalled();
    expect(rec.snapshot().phase).toBe("cancelled");
  });

  it("counts elapsed time only while listening", async () => {
    const { rec, recorders, advance, recording } = setup();
    await recording();
    advance(10_000);
    rec.pause();
    expect(recorders[0].state).toBe("paused");
    advance(30_000);
    expect(rec.elapsed()).toBe(10_000);
    rec.resume();
    advance(5_000);
    expect(rec.elapsed()).toBe(15_000);
    expect(rec.snapshot().phase).toBe("listening");
  });

  it("stops and transcribes on its own at the 120 second limit, excluding paused time", async () => {
    const { rec, fetchMock, advance, tracksStopped, recording } = setup();
    await recording();
    advance(60_000);
    rec.pause();
    advance(300_000);
    expect(rec.snapshot().phase).toBe("paused");
    rec.resume();
    advance(LIMIT_MS - STOP_MARGIN_MS - 60_000 - 1);
    expect(rec.snapshot().phase).toBe("listening");
    advance(1);
    expect(rec.snapshot()).toMatchObject({ phase: "transcribing", autoStopped: true });
    expect(rec.elapsed()).toBe(LIMIT_MS - STOP_MARGIN_MS);
    expect(tracksStopped()).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("uploads the recorder's actual MIME type and a capture session id through the proxy", async () => {
    const { rec, fetchMock, replies, recording } = setup({ mime: "audio/mp4" });
    await recording();
    rec.stop();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/transcribe");
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    const form = init?.body as FormData;
    const audio = form.get("audio") as File;
    expect(audio.type).toBe("audio/mp4");
    expect(audio.name).toBe("consultation.m4a");
    expect(audio.size).toBe(3);
    const meta = TranscribeMetadata.parse(JSON.parse(form.get("metadata") as string));
    expect(meta).toEqual({
      purpose: "consultation",
      sessionId: CAPTURE_ID,
      localeHint: "en-IN",
      processing: "local",
      participantAttestation: true,
      externalProcessingConsent: false,
    });
    replies[0].resolve(Response.json(transcript));
    await flush();
    expect(rec.snapshot().phase).toBe("done");
    expect(rec.snapshot().result?.segments).toHaveLength(1);
  });

  it("sends the language picked on the consent screen for this recording", async () => {
    const { rec, fetchMock } = setup();
    rec.begin();
    rec.attest(true);
    await rec.start("hi-IN");
    rec.stop();
    const form = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(TranscribeMetadata.parse(JSON.parse(form.get("metadata") as string)).localeHint).toBe("hi-IN");
  });

  it("keeps a recording local when cloud is enabled after capture starts", async () => {
    let cloud = false;
    const { rec, fetchMock, recording } = setup({ cloud: () => cloud });
    await recording();
    cloud = true;
    rec.stop();
    const form = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(TranscribeMetadata.parse(JSON.parse(form.get("metadata") as string))).toMatchObject({
      processing: "local", externalProcessingConsent: false,
    });
  });

  it("sends cloud with consent only when the cloud option is on, and expects a cloud reply", async () => {
    const metaOf = (f: ReturnType<typeof setup>["fetchMock"]) =>
      TranscribeMetadata.parse(JSON.parse((f.mock.calls[0][1]?.body as FormData).get("metadata") as string));

    const local = setup({ cloud: () => false });
    await local.recording();
    local.rec.stop();
    expect(metaOf(local.fetchMock)).toMatchObject({ processing: "local", externalProcessingConsent: false });
    local.replies[0].resolve(Response.json({ ...transcript, source: "cloud" }));
    await flush();
    expect(local.rec.snapshot().failure).toBe("invalid_reply");

    const cloud = setup({ cloud: () => true });
    await cloud.recording();
    cloud.rec.stop();
    expect(metaOf(cloud.fetchMock)).toMatchObject({ processing: "cloud", externalProcessingConsent: true });
    cloud.replies[0].resolve(Response.json({ ...transcript, source: "cloud" }));
    await flush();
    expect(cloud.rec.snapshot().phase).toBe("done");
  });

  it("sends a parameterised MIME type exactly as the recorder reports it", async () => {
    const { rec, fetchMock, recording } = setup();
    await recording();
    rec.stop();
    const audio = (fetchMock.mock.calls[0][1]?.body as FormData).get("audio") as File;
    expect(audio.type).toBe(MIME);
    expect(audio.name).toBe("consultation.ogg");
  });

  it("cancel stops the tracks and the recorder and discards a late transcription", async () => {
    const a = setup();
    await a.recording();
    a.rec.cancel();
    expect(a.tracksStopped()).toBe(true);
    expect(a.recorders[0].state).toBe("inactive");
    expect(a.rec.snapshot().phase).toBe("cancelled");
    expect(a.fetchMock).not.toHaveBeenCalled();

    const b = setup();
    await b.recording();
    b.rec.stop();
    const signal = b.fetchMock.mock.calls[0][1]?.signal as AbortSignal;
    b.rec.cancel();
    expect(signal.aborted).toBe(true);
    b.replies[0].resolve(Response.json(transcript));
    await flush();
    expect(b.rec.snapshot()).toMatchObject({ phase: "cancelled", result: null });
  });

  it("a profile switch aborts the upload, stops the tracks and drops the result", async () => {
    const a = setup();
    await a.recording();
    a.m.switchTo("b");
    expect(a.tracksStopped()).toBe(true);
    expect(a.rec.snapshot().phase).toBe("cancelled");

    const b = setup();
    await b.recording();
    b.rec.stop();
    const signal = b.fetchMock.mock.calls[0][1]?.signal as AbortSignal;
    b.m.switchTo("b");
    expect(signal.aborted).toBe(true);
    b.replies[0].resolve(Response.json(transcript));
    await flush();
    expect(b.rec.snapshot()).toMatchObject({ phase: "cancelled", result: null });
    b.rec.begin();
    expect(b.rec.snapshot().phase).toBe("cancelled");
  });

  it("drops a transcription when the session is no longer current even if nothing aborted it", async () => {
    let current = true;
    const { rec, replies, recording } = setup({ current: () => current });
    await recording();
    rec.stop();
    current = false;
    replies[0].resolve(Response.json(transcript));
    await flush();
    expect(rec.snapshot()).toMatchObject({ phase: "transcribing", result: null });
  });

  it("unmount and leaving the page stop the tracks; hiding the tab pauses", async () => {
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });

    const a = setup();
    const detachA = attachLifecycle(a.rec, win, doc);
    await a.recording();
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(a.rec.snapshot().phase).toBe("paused");
    detachA();
    expect(a.tracksStopped()).toBe(true);
    expect(a.rec.snapshot().phase).toBe("cancelled");

    const b = setup();
    attachLifecycle(b.rec, win, doc);
    await b.recording();
    win.dispatchEvent(new Event("pagehide"));
    expect(b.tracksStopped()).toBe(true);
    expect(b.rec.snapshot().phase).toBe("cancelled");
  });

  it("a voice service error keeps the clip in memory for a retry, then drops it", async () => {
    const { rec, fetchMock, replies, recording } = setup();
    await recording();
    rec.stop();
    replies[0].resolve(Response.json(envelope("PROVIDER_UNAVAILABLE", true), { status: 503 }));
    await flush();
    expect(rec.snapshot()).toMatchObject({ phase: "error", failure: "unavailable", canRetry: true });
    rec.retry();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = (fetchMock.mock.calls[0][1]?.body as FormData).get("audio") as File;
    const second = (fetchMock.mock.calls[1][1]?.body as FormData).get("audio") as File;
    expect(second.size).toBe(first.size);
    replies[1].resolve(Response.json(transcript));
    await flush();
    expect(rec.snapshot().phase).toBe("done");
  });

  it("network failure is retryable; no speech is final and lets the user record again", async () => {
    const a = setup();
    await a.recording();
    a.rec.stop();
    a.replies[0].reject(new TypeError("fetch failed"));
    await flush();
    expect(a.rec.snapshot()).toMatchObject({ phase: "error", failure: "unavailable", canRetry: true });

    const b = setup();
    await b.recording();
    b.rec.stop();
    b.replies[0].resolve(Response.json(envelope("NO_SPEECH", false), { status: 422 }));
    await flush();
    expect(b.rec.snapshot()).toMatchObject({ phase: "error", failure: "no_speech", canRetry: false });
    b.rec.retry();
    expect(b.fetchMock).toHaveBeenCalledOnce();
    b.rec.begin();
    expect(b.rec.snapshot()).toMatchObject({ phase: "attesting", attested: false });
  });

  it("an unexpected reply is not shown as a transcript", async () => {
    const { rec, replies, recording } = setup();
    await recording();
    rec.stop();
    replies[0].resolve(Response.json({ ...transcript, source: "fixture" }));
    await flush();
    expect(rec.snapshot()).toMatchObject({ phase: "error", failure: "invalid_reply", result: null });
  });
});

describe("ConsultationRecorder in command mode (Ask Ayu, #19)", () => {
  it("asks for the microphone only on start, with no attestation, and stops itself at 30 s", async () => {
    const { rec, deps, advance, fetchMock, tracksStopped } = setup({ mode: COMMAND, mime: "audio/webm;codecs=opus" });
    expect(deps.getUserMedia).not.toHaveBeenCalled();
    rec.begin();
    expect(deps.getUserMedia).not.toHaveBeenCalled();
    await rec.start();
    expect(deps.getUserMedia).toHaveBeenCalledOnce();
    expect(rec.snapshot()).toMatchObject({ phase: "listening", attested: false });
    advance(COMMAND_LIMIT_MS - STOP_MARGIN_MS - 1);
    expect(rec.snapshot().phase).toBe("listening");
    advance(1);
    expect(rec.snapshot()).toMatchObject({ phase: "transcribing", autoStopped: true });
    expect(rec.elapsed()).toBe(COMMAND_LIMIT_MS - STOP_MARGIN_MS);
    expect(tracksStopped()).toBe(true);
    const form = fetchMock.mock.calls[0][1]?.body as FormData;
    expect((form.get("audio") as File).name).toBe("command.webm");
    expect(TranscribeMetadata.parse(JSON.parse(form.get("metadata") as string))).toMatchObject({ purpose: "command", participantAttestation: false, processing: "local" });
  });

  it("elapsed never passes 0:30 and the consultation default is unchanged", async () => {
    const c = setup({ mode: COMMAND });
    c.rec.begin();
    await c.rec.start();
    c.advance(10_000);
    expect(c.rec.elapsed()).toBe(10_000);
    const d = setup();
    d.rec.begin();
    await d.rec.start();
    expect(d.deps.getUserMedia).not.toHaveBeenCalled();
    expect(d.rec.snapshot().phase).toBe("attesting");
    await d.recording();
    d.advance(COMMAND_LIMIT_MS);
    expect(d.rec.snapshot().phase).toBe("listening");
    expect(LIMIT_MS).toBe(120_000);
  });

  it("a profile switch stops a command capture and drops its transcript", async () => {
    const { m, rec, replies, tracksStopped } = setup({ mode: COMMAND });
    rec.begin();
    await rec.start();
    rec.stop();
    m.switchTo("b");
    expect(tracksStopped()).toBe(true);
    replies[0].resolve(Response.json(transcript));
    await flush();
    expect(rec.snapshot().result).toBeNull();
    expect(rec.snapshot().phase).toBe("cancelled");
  });
});

describe("cloud key and local fallback", () => {
  afterEach(() => writeSarvamKey(""));

  it("sends the user's key only when cloud is on", async () => {
    writeSarvamKey("sk-test-key");
    const off = setup({ cloud: () => false });
    await off.recording();
    off.rec.stop();
    expect(off.fetchMock.mock.calls[0][1]?.headers).toEqual({});
    off.replies[0].resolve(Response.json(transcript));
    await flush();

    const on = setup({ cloud: () => true });
    await on.recording();
    on.rec.stop();
    expect(on.fetchMock.mock.calls[0][1]?.headers).toEqual({ "X-Sarvam-Key": "sk-test-key" });
  });

  it("accepts a local reply when cloud was requested, but a local request must get local", async () => {
    const fallback = setup({ cloud: () => true });
    await fallback.recording();
    fallback.rec.stop();
    fallback.replies[0].resolve(Response.json({ ...transcript, source: "local" }));
    await flush();
    expect(fallback.rec.snapshot().phase).toBe("done");

    const local = setup({ cloud: () => false });
    await local.recording();
    local.rec.stop();
    local.replies[0].resolve(Response.json({ ...transcript, source: "cloud" }));
    await flush();
    expect(local.rec.snapshot().failure).toBe("invalid_reply");
  });

  it("opens a cloud reply as a Sarvam draft", () => {
    expect(draftFromTranscript({ ...transcript, source: "cloud" } as never, "p1", "hi-IN")).toMatchObject({ source: "cloud" });
  });
});

describe("draftFromTranscript", () => {
  it("opens the transcript as a local draft in the profile language with unknown speakers", () => {
    const d = draftFromTranscript(transcript as never, "p1", "ml-IN");
    expect(d).toMatchObject({ profileId: "p1", source: "local", fixtureId: null, locale: "ml-IN" });
    expect(d?.segments[0]).toMatchObject({ text: "Take one tablet after breakfast.", startMs: 0, endMs: 2500, speaker: "unknown", attributionSource: "none" });
  });
});
