// Client-side speech playback for Ayu. Never auto-plays: `speak` is called
// from a user action. Each call supersedes the previous one; stop(), a new
// speak(), or the session signal (profile switch) aborts the request and
// drops a late response instead of playing it.
import { ErrorEnvelope } from "@sva/contracts";

export type PlayerState = "idle" | "loading" | "playing" | "blocked" | "error";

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
};

const FAILED = "Ayu could not speak just now. The text is shown above.";
const BLOCKED = "Your browser blocked playback. Press Play to hear Ayu.";

export class SpeechPlayer {
  private token = 0;
  private ctl: AbortController | null = null;
  private audio: AudioLike | null = null;
  private url: string | null = null;
  private cache: { key: string; blob: Blob } | null = null;

  constructor(private readonly d: PlayerDeps) {}

  async speak(text: string, locale: string, sessionSignal?: AbortSignal): Promise<void> {
    this.stop();
    const token = ++this.token;
    const key = `${locale}\n${text}`;
    let blob = this.cache?.key === key ? this.cache.blob : null;
    if (!blob) {
      this.ctl = new AbortController();
      const signal = sessionSignal ? AbortSignal.any([this.ctl.signal, sessionSignal]) : this.ctl.signal;
      this.d.onState("loading");
      try {
        const r = await this.d.fetch("/api/speak", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text, locale }),
          signal,
        });
        if (token !== this.token || signal.aborted) return;
        if (!r.ok || (r.headers.get("content-type") ?? "").split(";")[0] !== "audio/wav") {
          const env = ErrorEnvelope.safeParse(await r.json().catch(() => null));
          if (token !== this.token) return;
          this.d.onState("error", env.success ? env.data.error.message : FAILED);
          return;
        }
        blob = await r.blob();
        if (token !== this.token || signal.aborted) return;
        this.cache = { key, blob };
      } catch {
        if (token === this.token && !signal.aborted) this.d.onState("error", FAILED);
        return;
      }
    }
    this.url = this.d.createUrl(blob);
    const audio = this.d.createAudio();
    this.audio = audio;
    audio.onended = () => token === this.token && this.finish("idle");
    audio.onerror = () => token === this.token && this.finish("error", FAILED);
    audio.src = this.url;
    await this.start(token);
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
