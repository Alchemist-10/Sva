// Client-side speech playback for Ayu. Never auto-plays: `speak` is called
// from a user action. Each call supersedes the previous one; stop(), a new
// speak(), or the session signal (profile switch) aborts the request and
// drops a late response instead of playing it. The session signal also stops
// audio that is already playing, so a profile switch silences it even if the
// owning component has not cleaned up yet (#26).
import { ErrorEnvelope } from "@sva/contracts";

export type PlayerState = "idle" | "loading" | "playing" | "blocked" | "error";
export type Voice = "prerendered" | "espeak" | "sarvam";

export type AudioLike = {
  src: string;
  onended: ((ev: Event) => void) | null;
  onerror: ((ev: Event | string) => void) | null;
  play(): Promise<void>;
  pause(): void;
};

export type PlayerDeps = {
  fetch: typeof fetch;
  createAudio: () => AudioLike;
  createUrl: (b: Blob) => string;
  revokeUrl: (u: string) => void;
  onState: (s: PlayerState, message?: string) => void;
  // Static pre-rendered audio for this exact text, if any; otherwise /api/speak.
  lookup?: (text: string, locale: string) => string | null;
  onVoice?: (v: Voice) => void;
  // Extra request headers for /api/speak (cloud consent and key). Empty unless cloud speech is active.
  speechHeaders?: () => Record<string, string>;
};

const FAILED = "Ayu could not speak just now. The text is shown above.";
const BLOCKED = "Your browser blocked playback. Press Play to hear Ayu.";

export class SpeechPlayer {
  private token = 0;
  private ctl: AbortController | null = null;
  private audio: AudioLike | null = null;
  private url: string | null = null;
  private cache: { key: string; blob: Blob; voice: Voice } | null = null;
  private unlisten: (() => void) | null = null;

  constructor(private readonly d: PlayerDeps) {}

  async speak(text: string, locale: string, sessionSignal?: AbortSignal): Promise<void> {
    this.stop();
    if (sessionSignal?.aborted) return;
    const token = ++this.token;
    if (sessionSignal) {
      const off = () => token === this.token && this.stop();
      sessionSignal.addEventListener("abort", off, { once: true });
      this.unlisten = () => sessionSignal.removeEventListener("abort", off);
    }
    const key = `${locale}\n${text}`;
    let hit = this.cache?.key === key ? this.cache : null;
    if (!hit) {
      this.ctl = new AbortController();
      const signal = sessionSignal ? AbortSignal.any([this.ctl.signal, sessionSignal]) : this.ctl.signal;
      const live = () => token === this.token && !signal.aborted;
      this.d.onState("loading");
      const url = this.d.lookup?.(text, locale) ?? null;
      const pre = url ? await this.fetchPrerendered(url, signal).catch(() => null) : null;
      if (!live()) return;
      if (pre) {
        hit = { key, blob: pre, voice: "prerendered" };
      } else {
        const res = await this.fetchSpeech(text, locale, signal);
        if (!live()) return;
        if ("error" in res) {
          this.d.onState("error", res.error);
          return;
        }
        hit = { key, blob: res.blob, voice: res.voice };
      }
      this.cache = hit;
    }
    this.d.onVoice?.(hit.voice);
    this.url = this.d.createUrl(hit.blob);
    const audio = this.d.createAudio();
    this.audio = audio;
    audio.onended = () => token === this.token && this.finish("idle");
    audio.onerror = () => token === this.token && this.finish("error", FAILED);
    audio.src = this.url;
    await this.start(token);
  }

  private async fetchPrerendered(url: string, signal: AbortSignal): Promise<Blob | null> {
    const r = await this.d.fetch(url, { signal });
    if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("audio/")) return null;
    return r.blob();
  }

  private async fetchSpeech(text: string, locale: string, signal: AbortSignal): Promise<{ blob: Blob; voice: Voice } | { error: string }> {
    try {
      const r = await this.d.fetch("/api/speak", {
        method: "POST",
        headers: { "content-type": "application/json", ...this.d.speechHeaders?.() },
        body: JSON.stringify({ text, locale }),
        signal,
      });
      if (r.ok && (r.headers.get("content-type") ?? "").split(";")[0] === "audio/wav") {
        const voice: Voice = r.headers.get("x-sva-voice") === "sarvam" ? "sarvam" : "espeak";
        return { blob: await r.blob(), voice };
      }
      const env = ErrorEnvelope.safeParse(await r.json().catch(() => null));
      return { error: env.success ? env.data.error.message : FAILED };
    } catch {
      return { error: FAILED };
    }
  }

  // Retry after the browser blocked playback; must run inside a user gesture.
  async resume(): Promise<void> {
    if (this.audio) await this.start(this.token);
  }

  private async start(token: number): Promise<void> {
    const audio = this.audio;
    if (!audio) return;
    try {
      await audio.play();
      if (token === this.token) this.d.onState("playing");
    } catch (e) {
      if (token !== this.token) return;
      if (e instanceof DOMException && e.name === "NotAllowedError") this.d.onState("blocked", BLOCKED);
      else this.finish("error", FAILED);
    }
  }

  private finish(s: PlayerState, message?: string): void {
    this.release();
    this.d.onState(s, message);
  }

  private release(): void {
    this.unlisten?.();
    this.unlisten = null;
    this.ctl?.abort();
    this.ctl = null;
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      this.audio = null;
    }
    if (this.url) {
      this.d.revokeUrl(this.url);
      this.url = null;
    }
  }

  stop(): void {
    this.token++;
    const active = this.audio !== null || this.ctl !== null;
    this.release();
    if (active) this.d.onState("idle");
  }
}
