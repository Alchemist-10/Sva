import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as health } from "../app/api/health/route";
import { POST as intent } from "../app/api/intent/route";
import { askAyu } from "../lib/ayu/ask";
import type { MedicationPlan } from "../lib/db/plans";
import { todaysOccurrences } from "../lib/plan/occurrences";
import {
  type Capability,
  capability,
  CapabilityMonitor,
  CHECKING,
  type HealthT,
  type MonitorDeps,
  nextDelay,
  probe,
  READY_POLL_MS,
  summary,
} from "../lib/status/capability";

const p = (state: "ready" | "unavailable" | "starting", provider: "faster-whisper" | "espeak-ng" | "rules") => ({ provider, mode: "local" as const, state });
const READY: HealthT = { schemaVersion: "1.0", status: "ready", stt: p("ready", "faster-whisper"), tts: p("ready", "espeak-ng"), extraction: p("ready", "rules") };
const NO_STT: HealthT = { ...READY, status: "unavailable", stt: p("unavailable", "faster-whisper") };

// Each outcome goes through the real /api/health route, so the proxy's mapping is part of the test.
async function viaRoute(upstream: () => Promise<Response>): Promise<Response> {
  vi.stubGlobal("fetch", vi.fn(upstream));
  try {
    return await health();
  } finally {
    vi.unstubAllGlobals();
  }
}
const OUTCOMES: Record<string, () => Promise<typeof fetch>> = {
  ok: async () => {
    const r = await viaRoute(async () => Response.json(READY));
    return async () => r;
  },
  provider_unavailable: async () => {
    const r = await viaRoute(async () => Response.json(NO_STT, { status: 503 }));
    return async () => r;
  },
  api_unreachable: async () => {
    const r = await viaRoute(async () => {
      throw new TypeError("connect ECONNREFUSED 127.0.0.1:8000");
    });
    return async () => r;
  },
  fetch_throws: async () => async () => {
    throw new TypeError("Failed to fetch");
  },
};

beforeEach(() => vi.stubEnv("API_INTERNAL_URL", "http://127.0.0.1:8000"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("capability model (#30)", () => {
  const cases: [boolean, string, Capability["state"], boolean, boolean][] = [
    [true, "ok", "ready", true, true],
    [false, "ok", "ready", true, true],
    [true, "provider_unavailable", "partial", false, true],
    [false, "provider_unavailable", "partial", false, true],
    [true, "api_unreachable", "api_unreachable", false, false],
    [false, "api_unreachable", "api_unreachable", false, false],
    [true, "fetch_throws", "host_unreachable", false, false],
    [false, "fetch_throws", "host_unreachable", false, false],
  ];
  it.each(cases)("onLine=%s, health %s -> %s", async (online, outcome, state, stt, tts) => {
    const c = capability(await probe(await OUTCOMES[outcome]()), online);
    expect(c).toMatchObject({ state, online, stt, tts, recovered: false });
    const text = summary(c);
    expect(text).not.toMatch(/\u2014/);
    if (state === "ready") {
      // Losing the internet does not stop local speech, and the status says so.
      expect(text).toContain("ready on the local host");
      expect(text).toContain(online ? "does not need the internet" : "local voice does not need it");
    } else {
      expect(text).not.toContain("ready");
      expect(text).toContain("still work on this device");
    }
    if (state === "api_unreachable") expect(text).toContain("local speech service is not responding");
    if (state === "host_unreachable") expect(text).toContain(online ? "Sva host could not be reached" : "This device is offline");
  });

  it("treats a cloud or not-ready provider as not ready for local voice", () => {
    const cloud = capability({ kind: "health", health: { ...READY, stt: { provider: "sarvam", mode: "cloud", state: "ready" } } }, true);
    expect(cloud.stt).toBe(false);
    const starting = capability({ kind: "health", health: { ...READY, status: "starting", stt: p("starting", "faster-whisper") } }, true);
    expect(starting).toMatchObject({ state: "starting", stt: false, tts: true });
  });

  it("an unexpected reply from the route counts as the API being unreachable", async () => {
    const r = await viaRoute(async () => Response.json({ ...READY, status: "nope" }));
    expect(capability(await probe(async () => r), true).state).toBe("api_unreachable");
    expect((await probe(async () => new Response("<html>", { status: 502 }))).kind).toBe("api_error");
  });

  it("says Voice is back only on the first ready check after a failure", () => {
    const ok = { kind: "health", health: READY } as const;
    expect(capability(ok, true, CHECKING).recovered).toBe(false);
    const down = capability({ kind: "api_error", code: "PROVIDER_UNAVAILABLE" }, true);
    const back = capability(ok, true, down);
    expect(back.recovered).toBe(true);
    expect(summary(back)).toMatch(/^Voice is back\./);
    expect(capability(ok, true, back).recovered).toBe(false);
  });

  it("polls every 30 s while ready and backs off 5, 10, 20, 30 s while not", () => {
    const ready = capability({ kind: "health", health: READY }, true);
    const down = capability({ kind: "no_host" }, true);
    expect(nextDelay(ready, 0)).toBe(READY_POLL_MS);
    expect([1, 2, 3, 4, 9].map((n) => nextDelay(down, n))).toEqual([5_000, 10_000, 20_000, 30_000, 30_000]);
  });
});

function harness(online = true) {
  const state = { online, visible: true, now: 0, up: "ready" as "ready" | "api" | "host" };
  const listeners = new Map<string, Set<() => void>>();
  const timers: { fn: () => void; ms: number; id: number }[] = [];
  let ids = 0;
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    if (state.up === "host") throw new TypeError("Failed to fetch");
    if (state.up === "api") return Response.json({ error: { code: "PROVIDER_UNAVAILABLE", message: "x", retryable: true }, requestId: "r" }, { status: 503 });
    return Response.json(READY);
  });
  const deps: MonitorDeps = {
    fetch,
    online: () => state.online,
    visible: () => state.visible,
    on: (target, type, fn) => {
      const key = `${target}:${type}`;
      const set = listeners.get(key) ?? new Set();
      set.add(fn);
      listeners.set(key, set);
      return () => set.delete(fn);
    },
    setTimer: (fn, ms) => {
      const t = { fn, ms, id: ++ids };
      timers.push(t);
      return t.id;
    },
    clearTimer: (id) => {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
    now: () => state.now,
  };
  const m = new CapabilityMonitor(deps);
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const fire = async (key: string) => {
    for (const fn of listeners.get(key) ?? []) fn();
    await settle();
  };
  const tick = async () => {
    const t = timers.shift();
    if (!t) throw new Error("no timer");
    state.now += t.ms;
    t.fn();
    await settle();
    return t.ms;
  };
  return { m, state, fetch, timers, listeners, fire, tick, settle };
}

describe("capability monitor", () => {
  it("recovers automatically when the API comes back, with no reload", async () => {
    const h = harness();
    h.state.up = "api";
    const seen: string[] = [];
    const off = h.m.subscribe(() => seen.push(h.m.snapshot().state));
    await h.settle();
    expect(h.m.snapshot().state).toBe("api_unreachable");
    expect(await h.tick()).toBe(5_000);
    expect(await h.tick()).toBe(10_000);
    h.state.up = "ready";
    expect(await h.tick()).toBe(20_000);
    expect(h.m.snapshot()).toMatchObject({ state: "ready", stt: true, recovered: true });
    expect(h.timers.map((t) => t.ms)).toEqual([READY_POLL_MS]);
    // A focus soon after keeps the message; the next timed check clears it.
    h.state.now += 3_000;
    await h.fire("window:focus");
    expect(h.m.snapshot().recovered).toBe(true);
    await h.tick();
    expect(h.m.snapshot().recovered).toBe(false);
    expect(seen).toEqual(["api_unreachable", "api_unreachable", "api_unreachable", "ready", "ready", "ready"]);
    off();
  });

  it("reports host loss, then rechecks immediately on the online event", async () => {
    const h = harness(false);
    h.state.up = "host";
    const off = h.m.subscribe(() => {});
    await h.settle();
    expect(h.m.snapshot()).toMatchObject({ state: "host_unreachable", online: false });
    h.state.online = true;
    h.state.up = "ready";
    await h.fire("window:online");
    expect(h.m.snapshot()).toMatchObject({ state: "ready", online: true, recovered: true });
    off();
  });

  it("keeps reporting ready while the browser says it is offline if the host still answers", async () => {
    const h = harness(true);
    const off = h.m.subscribe(() => {});
    await h.settle();
    h.state.online = false;
    await h.fire("window:offline");
    expect(h.m.snapshot()).toMatchObject({ state: "ready", online: false, stt: true, tts: true });
    expect(summary(h.m.snapshot())).toContain("local voice does not need it");
    off();
  });

  it("never polls a hidden page and checks again when it returns", async () => {
    const h = harness();
    const off = h.m.subscribe(() => {});
    await h.settle();
    expect(h.fetch).toHaveBeenCalledTimes(1);
    h.state.visible = false;
    await h.fire("document:visibilitychange");
    expect(h.timers).toHaveLength(0);
    h.state.visible = true;
    h.state.now += 60_000;
    await h.fire("document:visibilitychange");
    expect(h.fetch).toHaveBeenCalledTimes(2);
    expect(h.timers).toHaveLength(1);
    off();
  });

  it("throttles focus bursts and stops everything when the last user unmounts", async () => {
    const h = harness();
    const a = h.m.subscribe(() => {});
    const b = h.m.subscribe(() => {});
    await h.settle();
    await h.fire("window:focus");
    await h.fire("window:focus");
    expect(h.fetch).toHaveBeenCalledTimes(1);
    expect(h.timers).toHaveLength(1);
    a();
    expect(h.timers).toHaveLength(1);
    b();
    expect(h.timers).toHaveLength(0);
    expect([...h.listeners.values()].every((s) => s.size === 0)).toBe(true);
  });

  it("drops a check that finishes after the last user unmounts", async () => {
    const h = harness();
    let release!: (r: Response) => void;
    h.fetch.mockImplementationOnce((_u, init) => new Promise<Response>((r, j) => {
      release = r;
      init?.signal?.addEventListener("abort", () => j(new DOMException("aborted", "AbortError")));
    }));
    const off = h.m.subscribe(() => {});
    off();
    release(Response.json(READY));
    await h.settle();
    expect(h.m.snapshot().state).toBe("checking");
    expect(h.timers).toHaveLength(0);
  });
});

describe("daily care while the speech API is down", () => {
  it("typed Ask Ayu answers on the device when /api/intent cannot reach the API", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("connect ECONNREFUSED");
    }));
    const viaIntent = (async (_u: RequestInfo | URL, init?: RequestInit) =>
      intent(new Request("http://127.0.0.1:3000/api/intent", { ...init, headers: { ...init?.headers, origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" } }))) as typeof fetch;
    const r = await askAyu("What is due today?", "en-IN", "3b2f6c1e-9a7d-4c1b-8e2f-5d6a7b8c9d0e", new AbortController().signal, { fetch: viaIntent });
    expect(r).toMatchObject({ kind: "result", offline: true, result: { intent: "QUERY_TODAY" } });
  });

  it("today's dose states recompute from local data alone", () => {
    const net = vi.fn(async () => {
      throw new TypeError("offline");
    });
    vi.stubGlobal("fetch", net);
    const plan = {
      id: "aaaaaaaa-0b7d-4e57-9a43-3c5f1d2b8e10:v1",
      profileId: "p",
      candidateId: "aaaaaaaa-0b7d-4e57-9a43-3c5f1d2b8e10",
      candidateVersion: 1,
      consultationId: "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c99",
      transcriptRevision: 1,
      nameRaw: "metformin",
      strength: { value: 500, unit: "mg", raw: "500 mg" },
      dose: { value: 1, unit: "tablet", raw: "1 tablet" },
      frequency: "twice_daily",
      weekday: null,
      mealTiming: null,
      explicitTimes: ["08:00", "20:00"],
      startDate: null,
      endDate: null,
      status: "active",
      verification: { method: "prescription_checked", verifiedAt: "2026-11-30T00:00:00Z", attestedFields: [] },
      provenance: { transcriptRetained: true, quotes: [] },
      createdAt: "2026-11-30T00:00:00Z",
    } as MedicationPlan;
    // 08:30 and 10:30 in Kolkata (UTC+5:30): due, then not reported, as the 30 s clock advances.
    const at = (hhmm: string) => new Date(`2026-11-30T${hhmm}:00+05:30`);
    const st = (hhmm: string) => todaysOccurrences([plan], [], {}, at(hhmm), "Asia/Kolkata").map((o) => o.state);
    expect(st("08:30")).toEqual(["due", "upcoming"]);
    expect(st("10:30")).toEqual(["not_reported", "upcoming"]);
    expect(net).not.toHaveBeenCalled();
  });
});
