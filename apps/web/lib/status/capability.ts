// One capability model for every voice entry point (#30). It combines the
// browser's network flag with the real same-origin /api/health result:
//   - the health contract parsed: the speech API answered, use its provider states;
//   - a proxy ErrorEnvelope (PROVIDER_UNAVAILABLE/TIMEOUT/INTERNAL_ERROR): the web
//     server answered but the local speech API did not;
//   - the fetch itself failed: the web server (the Sva host) was not reached.
// navigator.onLine is never proof that speech works or not: the default stack is
// local, so losing the internet does not stop it. It only words the host case.
import { ErrorEnvelope, Health } from "@sva/contracts";
import type { z } from "zod";
import { apiUrl } from "@/lib/platform/api";

export type HealthT = z.infer<typeof Health>;

export type Probe =
  | { kind: "health"; health: HealthT }
  | { kind: "api_error"; code: string }
  | { kind: "no_host" };

export type CapabilityState = "checking" | "ready" | "starting" | "partial" | "api_unreachable" | "host_unreachable";

export type Capability = {
  state: CapabilityState;
  online: boolean;
  health: HealthT | null;
  stt: boolean;
  tts: boolean;
  extraction: boolean;
  // True after a check that found voice ready when the previous settled check did not.
  recovered: boolean;
};

export const CHECKING: Capability = { state: "checking", online: true, health: null, stt: false, tts: false, extraction: false, recovered: false };

const localReady = (p: HealthT["stt"]) => p.state === "ready" && p.mode === "local";

export async function probe(fetcher: typeof fetch, signal?: AbortSignal): Promise<Probe> {
  let r: Response;
  try {
    r = await fetcher(apiUrl("/api/health"), { cache: "no-store", signal });
  } catch {
    return { kind: "no_host" };
  }
  const body: unknown = await r.json().catch(() => null);
  const h = Health.safeParse(body);
  if (h.success) return { kind: "health", health: h.data };
  const env = ErrorEnvelope.safeParse(body);
  return { kind: "api_error", code: env.success ? env.data.error.code : "INTERNAL_ERROR" };
}

export function capability(p: Probe, online: boolean, prev: Capability = CHECKING): Capability {
  const base = { online, health: null, stt: false, tts: false, extraction: false };
  let next: Capability;
  if (p.kind === "no_host") next = { ...base, state: "host_unreachable", recovered: false };
  else if (p.kind === "api_error") next = { ...base, state: "api_unreachable", recovered: false };
  else {
    const h = p.health;
    const stt = localReady(h.stt);
    const tts = localReady(h.tts);
    const extraction = h.extraction.state === "ready";
    const state = h.status === "ready" ? "ready" : h.status === "starting" ? "starting" : "partial";
    next = { online, health: h, stt, tts, extraction, state, recovered: false };
  }
  next.recovered = next.state === "ready" && prev.state !== "checking" && prev.state !== "ready";
  return next;
}

// The one sentence shown in the voice status and next to disabled voice actions.
export function summary(c: Capability): string {
  const saved = "Your saved records, today's doses and typed questions to Ayu still work on this device.";
  switch (c.state) {
    case "checking":
      return "Checking the voice service.";
    case "ready": {
      const lead = c.recovered ? "Voice is back. " : "";
      const net = c.online ? "It does not need the internet." : "This device reports no internet connection; local voice does not need it.";
      return `${lead}Voice processing is ready on the Sva server. ${net}`;
    }
    case "starting":
      return "Voice service is starting.";
    case "partial":
      return `Some voice features are not available right now. ${saved}`;
    case "api_unreachable":
      return `Voice processing is unavailable. The local speech service is not responding. ${saved}`;
    case "host_unreachable":
      return c.online
        ? `Voice processing is unavailable. The Sva host could not be reached. ${saved}`
        : `Voice processing is unavailable. This device is offline and the Sva host could not be reached. ${saved}`;
  }
}

export const READY_POLL_MS = 30_000;
const DOWN_POLL_MS = [5_000, 10_000, 20_000, 30_000];

// Foreground poll delay after `failures` consecutive failed checks: 30 s while
// ready, a short backoff (5, 10, 20, then 30 s) while not.
export function nextDelay(c: Capability, failures: number): number {
  if (c.state === "ready") return READY_POLL_MS;
  return DOWN_POLL_MS[Math.min(Math.max(failures - 1, 0), DOWN_POLL_MS.length - 1)];
}

export type MonitorDeps = {
  fetch: typeof fetch;
  online: () => boolean;
  visible: () => boolean;
  on: (target: "window" | "document", type: string, fn: () => void) => () => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (id: unknown) => void;
  now: () => number;
};

const MIN_GAP_MS = 2_000;
const PROBE_TIMEOUT_MS = 10_000;

// Checks on start, on online/offline, when the page returns to the foreground,
// and on a foreground timer. Hidden pages are never polled; nothing runs after stop.
export class CapabilityMonitor {
  private cap: Capability = CHECKING;
  private subs = new Set<() => void>();
  private timer: unknown = null;
  private offs: (() => void)[] = [];
  private inflight: AbortController | null = null;
  private failures = 0;
  private last = -Infinity;

  constructor(private deps: MonitorDeps) {}

  snapshot = (): Capability => this.cap;

  subscribe = (fn: () => void): (() => void) => {
    this.subs.add(fn);
    if (this.subs.size === 1) this.start();
    return () => {
      this.subs.delete(fn);
      if (this.subs.size === 0) this.stop();
    };
  };

  recheck = (): Promise<void> => this.check(true);

  private start() {
    const d = this.deps;
    const soon = () => void this.check(false);
    const net = () => {
      this.failures = 0;
      void this.check(true);
    };
    this.offs = [
      d.on("window", "online", net),
      d.on("window", "offline", net),
      d.on("window", "focus", soon),
      d.on("document", "visibilitychange", soon),
    ];
    void this.check(true);
  }

  private stop() {
    for (const off of this.offs) off();
    this.offs = [];
    this.clear();
    this.inflight?.abort();
    this.inflight = null;
  }

  private clear() {
    if (this.timer !== null) this.deps.clearTimer(this.timer);
    this.timer = null;
  }

  private schedule() {
    this.clear();
    if (this.subs.size === 0 || !this.deps.visible()) return;
    this.timer = this.deps.setTimer(() => {
      this.timer = null;
      void this.check(true);
    }, nextDelay(this.cap, this.failures));
  }

  private async check(force: boolean): Promise<void> {
    const d = this.deps;
    if (!d.visible()) return this.clear();
    if (this.inflight) return;
    if (!force && d.now() - this.last < MIN_GAP_MS) {
      if (this.timer === null) this.schedule();
      return;
    }
    const ctl = new AbortController();
    this.inflight = ctl;
    this.last = d.now();
    // A host that accepts the connection but never answers counts as unreachable.
    const p = await probe(d.fetch, AbortSignal.any([ctl.signal, AbortSignal.timeout(PROBE_TIMEOUT_MS)]));
    if (ctl.signal.aborted) return;
    this.inflight = null;
    const prev = this.cap;
    this.cap = capability(p, d.online(), prev);
    // A focus or visibility check keeps "Voice is back" until the next timed or forced check.
    if (!force && prev.recovered && this.cap.state === "ready") this.cap.recovered = true;
    this.failures = this.cap.state === "ready" ? 0 : this.failures + 1;
    for (const fn of this.subs) fn();
    this.schedule();
  }
}
