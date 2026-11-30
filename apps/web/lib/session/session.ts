// One working session per active profile. Voice capture, transcription,
// review drafts and pending Ayu intents must take the current Session, pass
// its `signal` to fetches and recorders, and check `isCurrent` (or use
// `guard`) before applying any async result. Switching or clearing the
// profile, or an explicit cancel, aborts the old signal and starts a new
// session, so stale results are dropped instead of applied to the wrong
// profile (AGENTS.md section 3, SPEC T08).

export type InvalidationReason = "profile_switch" | "profile_cleared" | "cancel";

export type Session = {
  readonly id: string;
  readonly profileId: string | null;
  readonly generation: number;
  readonly signal: AbortSignal;
};

export class StaleSessionError extends Error {
  constructor(readonly reason: InvalidationReason | "unknown") {
    super("Session is no longer current");
    this.name = "StaleSessionError";
  }
}

type Listener = (next: Session, reason: InvalidationReason) => void;

export class SessionManager {
  private ctl = new AbortController();
  private session: Session;
  private readonly listeners = new Set<Listener>();

  constructor(profileId: string | null = null) {
    this.session = this.make(profileId, 0);
  }

  private make(profileId: string | null, generation: number): Session {
    return { id: crypto.randomUUID(), profileId, generation, signal: this.ctl.signal };
  }

  current(): Session {
    return this.session;
  }

  isCurrent(s: Pick<Session, "id">): boolean {
    return s.id === this.session.id;
  }

  private rotate(profileId: string | null, reason: InvalidationReason): Session {
    this.ctl.abort(reason);
    this.ctl = new AbortController();
    this.session = this.make(profileId, this.session.generation + 1);
    for (const fn of this.listeners) fn(this.session, reason);
    return this.session;
  }

  // Selecting the profile that is already active keeps the session.
  switchTo(profileId: string | null): Session {
    if (profileId === this.session.profileId) return this.session;
    return this.rotate(profileId, profileId === null ? "profile_cleared" : "profile_switch");
  }

  invalidate(reason: InvalidationReason = "cancel"): Session {
    return this.rotate(this.session.profileId, reason);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // Resolves only if `s` is still current when `work` settles.
  async guard<T>(s: Session, work: Promise<T>): Promise<T> {
    const value = await work;
    if (!this.isCurrent(s)) throw new StaleSessionError(reasonOf(s.signal));
    return value;
  }

  // Runs a confirmed write (report, snooze, measurement, symptom, receipt apply)
  // for the profile `s` was prepared under, only while `s` is still current, and
  // drops its result if the session changed meanwhile. The repository re-checks
  // that this profile is still the active one, so a stale preview can only fail;
  // it never writes for the profile that is active now. A failure that settles
  // after a switch is reported as stale too, so its message is not shown for
  // the new profile.
  async commit<T>(s: Session, write: (profileId: string) => Promise<T>): Promise<T> {
    if (s.profileId === null || !this.isCurrent(s)) throw new StaleSessionError(reasonOf(s.signal));
    try {
      return await this.guard(s, write(s.profileId));
    } catch (e) {
      if (!this.isCurrent(s)) throw new StaleSessionError(reasonOf(s.signal));
      throw e;
    }
  }
}

export function reasonOf(signal: AbortSignal): InvalidationReason | "unknown" {
  const r: unknown = signal.reason;
  return r === "profile_switch" || r === "profile_cleared" || r === "cancel" ? r : "unknown";
}
