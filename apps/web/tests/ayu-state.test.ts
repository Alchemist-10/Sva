import { describe, expect, it } from "vitest";
import { HAPPY_DURATION_MS, mapVoiceToAyuState, type AyuStateInput } from "../components/ayu/AyuState";
import { rmsFromTimeDomain, smoothLevel } from "../lib/voice/level";

const base: AyuStateInput = { phase: "idle", playerState: "idle", urgent: false, offline: false, confirmed: false, stepError: false };
const map = (p: Partial<AyuStateInput>) => mapVoiceToAyuState({ ...base, ...p });

describe("mapVoiceToAyuState", () => {
  it("urgent overrides everything with concerned", () => {
    expect(map({ urgent: true, phase: "listening", playerState: "playing", stepError: true, confirmed: true, offline: true })).toBe("concerned");
  });
  it("maps capture and processing phases", () => {
    expect(map({ phase: "listening", playerState: "playing" })).toBe("listening");
    expect(map({ phase: "paused" })).toBe("idle");
    expect(map({ phase: "stopping" })).toBe("thinking");
    expect(map({ phase: "transcribing" })).toBe("thinking");
    expect(map({ phase: "thinking" })).toBe("thinking");
    expect(map({ playerState: "loading" })).toBe("thinking");
  });
  it("maps playback, errors, confirmation and offline in order", () => {
    expect(map({ playerState: "playing", stepError: true })).toBe("speaking");
    expect(map({ stepError: true, confirmed: true })).toBe("error");
    expect(map({ phase: "error", confirmed: true })).toBe("error");
    expect(map({ playerState: "error" })).toBe("error");
    expect(map({ confirmed: true, offline: true })).toBe("happy");
    expect(map({ offline: true })).toBe("sleeping");
    expect(map({ offline: true, phase: "paused" })).toBe("sleeping");
    expect(map({ playerState: "blocked" })).toBe("idle");
    expect(map({})).toBe("idle");
  });
  it("is deterministic and has a one-second happy window", () => {
    expect(map({ confirmed: true })).toBe(map({ confirmed: true }));
    expect(HAPPY_DURATION_MS).toBe(1000);
  });
});

describe("level math", () => {
  it("rmsFromTimeDomain is 0 for silence and empty input, 1 for a full-scale square wave", () => {
    expect(rmsFromTimeDomain(new Uint8Array(64).fill(128))).toBe(0);
    expect(rmsFromTimeDomain(new Uint8Array(0))).toBe(0);
    const sq = Uint8Array.from({ length: 64 }, (_, i) => (i % 2 ? 0 : 255));
    expect(rmsFromTimeDomain(sq)).toBeCloseTo(1, 2);
    expect(rmsFromTimeDomain(sq)).toBeLessThanOrEqual(1);
  });
  it("smoothLevel attacks fast and releases slowly", () => {
    expect(smoothLevel(0, 1)).toBeCloseTo(0.5);
    expect(smoothLevel(1, 0)).toBeCloseTo(0.85);
    expect(1 - smoothLevel(1, 0)).toBeLessThan(smoothLevel(0, 1));
    expect(smoothLevel(0.4, 0.4)).toBeCloseTo(0.4);
  });
});
