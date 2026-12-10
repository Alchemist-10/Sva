import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openDb, request, transact } from "@/lib/db/idb";
import { MAX_COACH_MARKS, clampCoachSteps, coachKey, dismissCoach, isCoachDismissed, resetAllCoachMarks } from "@/lib/ux/coach";
import { playTone } from "@/lib/ux/feedback";
import { toPlainError } from "@/lib/ux/plainError";

let seq = 0;
const freshName = () => `ux-kit-${++seq}`;

describe("coach marks persist in the meta store", () => {
  it("a dismissal is still there when the database is reopened", async () => {
    const factory = new IDBFactory();
    const name = freshName();
    const first = await openDb(factory, name);
    expect(await isCoachDismissed(first, "today")).toBe(false);
    await dismissCoach(first, "today");
    first.close();

    const second = await openDb(factory, name);
    expect(await isCoachDismissed(second, "today")).toBe(true);
    expect(await isCoachDismissed(second, "readings")).toBe(false);
    second.close();
  });

  it("reset clears only coach keys and leaves other meta keys alone", async () => {
    const factory = new IDBFactory();
    const db = await openDb(factory, freshName());
    await transact(db, ["meta"], "readwrite", async (t) => {
      await request(t.objectStore("meta").put({ key: "activeProfileId", value: "p1" }));
      await request(t.objectStore("meta").put({ key: "deviceId", value: "d1" }));
    });
    await dismissCoach(db, "today");
    await dismissCoach(db, "readings");

    await resetAllCoachMarks(db);

    expect(await isCoachDismissed(db, "today")).toBe(false);
    expect(await isCoachDismissed(db, "readings")).toBe(false);
    const kept = await transact(db, ["meta"], "readonly", async (t) => ({
      active: await request(t.objectStore("meta").get("activeProfileId")),
      device: await request(t.objectStore("meta").get("deviceId")),
    }));
    expect(kept.active).toEqual({ key: "activeProfileId", value: "p1" });
    expect(kept.device).toEqual({ key: "deviceId", value: "d1" });
    db.close();
  });

  it("uses a prefixed key per surface", () => {
    expect(coachKey("today")).toBe("coachDismissed:today");
  });

  it("slices more than MAX_COACH_MARKS steps down to the limit", () => {
    expect(MAX_COACH_MARKS).toBe(3);
    const five = ["a", "b", "c", "d", "e"];
    expect(clampCoachSteps(five)).toEqual(["a", "b", "c"]);
    expect(clampCoachSteps(["a"])).toEqual(["a"]);
  });
});

describe("toPlainError", () => {
  const fallback = "We could not finish this just now.";

  it("never passes raw text through, even a plain sentence or a short network message", () => {
    expect(toPlainError(new Error("Your reading was not saved."), fallback)).toBe(fallback);
    expect(toPlainError("Pick a time for the reminder.", fallback)).toBe(fallback);
    expect(toPlainError(new Error("Failed to fetch"), fallback)).toBe(fallback);
  });

  it("drops stack traces", () => {
    expect(toPlainError(new Error("Failed\n    at save (save.ts:12:3)"), fallback)).toBe(fallback);
    expect(toPlainError(new Error("Failed at save (save.ts:12)"), fallback)).toBe(fallback);
  });

  it("drops error class prefixes", () => {
    expect(toPlainError(new Error("TypeError: Cannot read properties of undefined"), fallback)).toBe(fallback);
    expect(toPlainError(new Error("DOMException: quota exceeded"), fallback)).toBe(fallback);
  });

  it("drops HTTP status numbers", () => {
    expect(toPlainError(new Error("Request failed with status 500"), fallback)).toBe(fallback);
  });

  it("drops ZodError text and JSON dumps", () => {
    expect(toPlainError(new Error("ZodError: invalid_type at medicines"), fallback)).toBe(fallback);
    expect(toPlainError(new Error('[{"code":"invalid_type","path":["name"]}]'), fallback)).toBe(fallback);
  });

  it("uses the fallback for empty or unknown input", () => {
    expect(toPlainError(undefined, fallback)).toBe(fallback);
    expect(toPlainError({ code: 500 }, fallback)).toBe(fallback);
    expect(toPlainError("", fallback)).toBe(fallback);
  });
});

describe("playTone", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubAudio(reduce: boolean) {
    const created = vi.fn();
    class FakeAudioContext {
      currentTime = 0;
      destination = {};
      constructor() {
        created();
      }
      createOscillator() {
        return { frequency: { value: 0 }, connect: () => ({ connect: () => ({}) }), start: () => undefined, stop: () => undefined, onended: null };
      }
      createGain() {
        return { gain: { value: 0 }, connect: () => ({}) };
      }
      close() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal("window", { matchMedia: () => ({ matches: reduce }) });
    return created;
  }

  it("does nothing when disabled", () => {
    const created = stubAudio(false);
    playTone("listen_start", false);
    expect(created).not.toHaveBeenCalled();
  });

  it("does nothing when the user prefers reduced motion", () => {
    const created = stubAudio(true);
    playTone("listen_start", true);
    expect(created).not.toHaveBeenCalled();
  });

  it("plays when enabled and motion is allowed", () => {
    const created = stubAudio(false);
    playTone("listen_stop", true);
    expect(created).toHaveBeenCalledTimes(1);
  });
});
