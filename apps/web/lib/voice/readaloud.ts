// Reads the displayed medication proposal aloud (#18). Audio only: this module
// has no repository, no verification state and no write path, so playback can
// never change a record or tick a check. Each play is tied to the readback key
// and the session. An edit (`sync` with a new key), Stop, or a session change
// stops playback and drops late responses; the caption is kept but marked stale.
import { Capabilities } from "@sva/contracts";
import type { MedicationProposal } from "@/lib/plan/medication";
import { type Readback, readback, type ReadbackLocale, tooLong } from "@/lib/plan/readback";
import { apiUrl } from "@/lib/platform/api";
import type { Session } from "@/lib/session/session";
import { cloudSpeechHeaders } from "./cloudSpeech";
import { type PlayerDeps, type PlayerState, SpeechPlayer, type Voice } from "./player";

export type ReadAloudView = {
  state: PlayerState;
  // Exactly the text and locale sent to /api/speak.
  caption: Readback | null;
  stale: boolean;
  note: string;
  message: string;
  voice: Voice | null;
};

export type Guard = <T>(s: Session, work: Promise<T>) => Promise<T>;
export type ReadAloudDeps = Pick<PlayerDeps, "fetch" | "createAudio" | "createUrl" | "revokeUrl"> & {
  onView: (v: ReadAloudView) => void;
};

export const IDLE: ReadAloudView = { state: "idle", caption: null, stale: false, note: "", message: "", voice: null };

const NAMES: Record<ReadbackLocale, string> = { "en-IN": "English", "ml-IN": "Malayalam", "hi-IN": "Hindi" };
const NO_VOICE = "Speech is unavailable right now. Read the text below.";
const TOO_LONG = "This is too long to read aloud in one go. Read the text below.";

export class ReadAloud {
  private readonly player: SpeechPlayer;
  private view: ReadAloudView = IDLE;
  private token = 0;
  private ctl: AbortController | null = null;
  private key: string | null = null;

  constructor(private readonly d: ReadAloudDeps) {
    this.player = new SpeechPlayer({
      ...d,
      speechHeaders: cloudSpeechHeaders,
      preferDeviceVoice: true,
      onVoice: (voice) => this.set({ voice }),
      onState: (state, message) => this.set({ state, message: message ?? "" }),
    });
  }

  current(): ReadAloudView {
    return this.view;
  }

  async play(p: MedicationProposal, locale: ReadbackLocale, revision: number, session: Session, guard: Guard): Promise<void> {
    this.halt();
    const token = ++this.token;
    const ctl = new AbortController();
    this.ctl = ctl;
    const signal = AbortSignal.any([session.signal, ctl.signal]);
    const want = readback(p, locale, revision);
    this.key = want.key;
    this.set({ state: "loading", caption: null, stale: false, note: "", message: "", voice: null });
    let voices: readonly string[] | null;
    try {
      voices = await guard(session, this.voices(signal));
    } catch {
      return;
    }
    if (token !== this.token || signal.aborted) return;
    if (voices && voices.length === 0) return this.set({ state: "error", caption: want, message: NO_VOICE });
    const english = voices !== null && locale !== "en-IN" && !voices.includes(locale) && voices.includes("en-IN");
    const said = english ? readback(p, "en-IN", revision) : want;
    const note = english ? `${NAMES[locale]} voice is not available here. Reading in English.` : "";
    if (tooLong(said)) return this.set({ state: "error", caption: said, note, message: TOO_LONG });
    this.set({ caption: said, note });
    await this.player.speak(said.text, said.locale, signal);
  }

  private async voices(signal: AbortSignal): Promise<readonly string[] | null> {
    try {
      const r = await this.d.fetch(apiUrl("/api/capabilities"), { signal, cache: "no-store" });
      const c = Capabilities.safeParse(await r.json());
      return c.success ? c.data.tts.locales : null;
    } catch {
      return null;
    }
  }

  // Called with the key of what is displayed now; any difference stops playback.
  sync(key: string): void {
    if (this.key === null || this.key === key) return;
    this.halt();
    this.set({ state: "idle", stale: this.view.caption !== null, message: "" });
  }

  // Profile switch, session cancel or unmount.
  reset(): void {
    this.halt();
    this.set({ state: "idle", stale: this.view.caption !== null, message: "" });
  }

  stop(): void {
    this.token++;
    this.ctl?.abort();
    this.ctl = null;
    this.player.stop();
    this.set({ state: "idle", message: "" });
  }

  resume(): Promise<void> {
    return this.player.resume();
  }

  private halt(): void {
    this.token++;
    this.ctl?.abort();
    this.ctl = null;
    this.key = null;
    this.player.stop();
  }

  private set(patch: Partial<ReadAloudView>): void {
    this.view = { ...this.view, ...patch };
    this.d.onView(this.view);
  }
}
