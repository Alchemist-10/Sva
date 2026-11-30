import { describe, expect, it, vi } from "vitest";
import { SessionManager, StaleSessionError } from "../lib/session/session";

describe("SessionManager", () => {
  it("switching profile aborts the previous session and starts a new one", () => {
    const m = new SessionManager("a");
    const s1 = m.current();
    const s2 = m.switchTo("b");
    expect(s1.signal.aborted).toBe(true);
    expect(s1.signal.reason).toBe("profile_switch");
    expect(m.isCurrent(s1)).toBe(false);
    expect(m.isCurrent(s2)).toBe(true);
    expect(s2.profileId).toBe("b");
    expect(s2.generation).toBe(s1.generation + 1);
    expect(s2.signal.aborted).toBe(false);
  });

  it("re-selecting the active profile keeps the session", () => {
    const m = new SessionManager("a");
    const s1 = m.current();
    expect(m.switchTo("a")).toBe(s1);
    expect(s1.signal.aborted).toBe(false);
  });

  it("clearing the profile and explicit cancel invalidate with their reasons", () => {
    const m = new SessionManager("a");
    const s1 = m.current();
    m.invalidate("cancel");
    expect(s1.signal.reason).toBe("cancel");
    expect(m.current().profileId).toBe("a");
    const s2 = m.current();
    m.switchTo(null);
    expect(s2.signal.reason).toBe("profile_cleared");
  });

  it("guard drops a result that resolves after a profile switch", async () => {
    const m = new SessionManager("a");
    const s = m.current();
    let resolve!: (v: string) => void;
    const pending = m.guard(s, new Promise<string>((r) => (resolve = r)));
    m.switchTo("b");
    resolve("transcript for a");
    await expect(pending).rejects.toBeInstanceOf(StaleSessionError);
    await expect(m.guard(m.current(), Promise.resolve("ok"))).resolves.toBe("ok");
  });

  it("aborts in-flight fetches tied to the old session", async () => {
    const m = new SessionManager("a");
    const fetchLike = (signal: AbortSignal) =>
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    const inflight = fetchLike(m.current().signal);
    m.switchTo("b");
    await expect(inflight).rejects.toBe("profile_switch");
  });

  it("notifies subscribers and supports unsubscribe", () => {
    const m = new SessionManager(null);
    const fn = vi.fn();
    const off = m.subscribe(fn);
    m.switchTo("a");
    expect(fn).toHaveBeenCalledWith(m.current(), "profile_switch");
    off();
    m.switchTo("b");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
