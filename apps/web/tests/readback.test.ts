import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Evidence, MedicationProposal } from "@sva/contracts";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConsultationRepository } from "../lib/db/consultations";
import { DoseRepository } from "../lib/db/doses";
import { openDb } from "../lib/db/idb";
import { NoteRepository } from "../lib/db/notes";
import { ObservationRepository } from "../lib/db/observations";
import { PlanRepository } from "../lib/db/plans";
import { ProfileRepository } from "../lib/db/profiles";
import { SymptomRepository } from "../lib/db/symptoms";
import { buildProposal, EMPTY_FORM, type MedForm, type MedicationProposal as Proposal } from "../lib/plan/medication";
import { readback, readbackKey, type ReadbackLocale } from "../lib/plan/readback";
import { SessionManager } from "../lib/session/session";
import { type AudioLike } from "../lib/voice/player";
import { ReadAloud, type ReadAloudView } from "../lib/voice/readaloud";

const ID = "11111111-1111-4111-8111-111111111111";
const SEG = "22222222-2222-4222-8222-222222222222";
const LOCALES: ReadbackLocale[] = ["en-IN", "ml-IN", "hi-IN"];

const FULL: MedForm = {
  ...EMPTY_FORM,
  name: "Metformin",
  strengthValue: "500",
  strengthUnit: "mg",
  doseValue: "1",
  doseUnit: "tablet",
  frequency: "twice_daily",
  mealRelation: "after",
  meal: "breakfast",
  times: "08:00, 20:00",
  startDate: "2026-12-01",
};

const ev = (quote: string, startChar = 0): Evidence => ({ segmentId: SEG, revision: 2, startChar, endChar: startChar + Array.from(quote).length, quote });

function prop(f: MedForm, evidence: Partial<Record<keyof Proposal, Evidence>> = {}): Proposal {
  const r = buildProposal(ID, f, evidence as never);
  if (!r.success) throw new Error(r.error.message);
  return r.data;
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object") {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

describe("readback text", () => {
  it("reads every displayed field of a full proposal in English", () => {
    const r = readback(prop(FULL), "en-IN", 2);
    expect(r.locale).toBe("en-IN");
    expect(r.text).toBe(
      "Proposed medication, not verified yet. Check it against the prescription. Medicine name: Metformin. Strength: 500 mg. Dose: 1 tablet. Frequency: Twice daily. Day of the week: not given. Timing with meals: After breakfast. Clock times: 08:00, 20:00. Start date: 2026-12-01. Transcript revision 2.",
    );
  });

  it("reads missing fields as not given in a partial proposal, in every locale", () => {
    const p = prop({ ...EMPTY_FORM, name: "Dolo 650" });
    expect(readback(p, "en-IN", 1).text).toBe(
      "Proposed medication, not verified yet. Check it against the prescription. Medicine name: Dolo 650. Strength: not given. Dose: not given. Frequency: not given. Day of the week: not given. Timing with meals: not given. Clock times: not given. Start date: not given. Transcript revision 1.",
    );
    expect(readback(p, "ml-IN", 1).text.split("നൽകിയിട്ടില്ല").length - 1).toBe(7);
    expect(readback(p, "hi-IN", 1).text.split("नहीं बताया गया").length - 1).toBe(7);
  });

  it("reads ambiguous fields as unclear, never as a value", () => {
    const base = prop({ ...FULL, strengthValue: "" });
    const p = MedicationProposal.parse({ ...base, strength: { status: "ambiguous", origin: "extraction", evidence: ev("five hundred or two fifty"), value: null } });
    expect(readback(p, "en-IN", 2).text).toContain("Strength: unclear in the transcript.");
    expect(readback(p, "ml-IN", 2).text).toContain("വീര്യം: ട്രാൻസ്ക്രിപ്റ്റിൽ വ്യക്തമല്ല.");
    expect(readback(p, "hi-IN", 2).text).toContain("स्ट्रेंथ: ट्रांसक्रिप्ट में स्पष्ट नहीं।");
  });

  it("keeps the medicine name byte for byte in en, ml and hi", () => {
    for (const name of ["Metformin", "Glycomet-GP 1", "ഗ്ലൈക്കോമെറ്റ്", "मेटफॉर्मिन", "Amlódipine  SR", "Thyronorm 25 mcg."]) {
      for (const l of LOCALES) {
        const r = readback(prop({ ...FULL, name }), l, 3);
        expect(Buffer.from(r.text, "utf-8").includes(Buffer.from(`: ${name}${l === "hi-IN" ? "।" : "."}`, "utf-8"))).toBe(true);
      }
    }
  });

  it("keeps numbers, units and times as displayed in Malayalam and Hindi", () => {
    const ml = readback(prop(FULL), "ml-IN", 2).text;
    const hi = readback(prop(FULL), "hi-IN", 2).text;
    for (const t of [ml, hi]) for (const v of ["500 mg", "1 tablet", "08:00, 20:00", "2026-12-01"]) expect(t).toContain(v);
    expect(ml).toContain("പ്രാതലിന് ശേഷം");
    expect(hi).toContain("नाश्ते के बाद");
    expect(ml).toContain("ദിവസം രണ്ടുതവണ");
    expect(hi).toContain("दिन में दो बार");
  });

  it("changes the key on any value, evidence or revision change, not on locale", () => {
    const p = prop(FULL);
    const k = readbackKey(p, 2);
    expect(readback(p, "ml-IN", 2).key).toBe(k);
    const edits: Partial<MedForm>[] = [
      { name: "Metformin " + "XR" },
      { strengthValue: "1000" },
      { strengthUnit: "g" },
      { doseValue: "2" },
      { doseUnit: "tab" },
      { frequency: "daily" },
      { mealRelation: "before" },
      { meal: "dinner" },
      { times: "08:00, 21:00" },
      { startDate: "2026-12-02" },
    ];
    const keys = new Set([k, readbackKey(p, 3), ...edits.map((e) => readbackKey(prop({ ...FULL, ...e }), 2))]);
    expect(keys.size).toBe(edits.length + 2);
    const a = readbackKey(prop(FULL, { name: ev("Metformin") }), 2);
    const b = readbackKey(prop(FULL, { name: ev("Metformin", 4) }), 2);
    expect(new Set([k, a, b]).size).toBe(3);
  });
});

class FakeAudio implements AudioLike {
  src = "";
  onended: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event | string) => void) | null = null;
  playing = false;
  constructor(private readonly impl: () => Promise<void>) {}
  play() {
    return this.impl().then(() => {
      this.playing = true;
    });
  }
  pause() {
    this.playing = false;
  }
}

const caps = (locales: string[]) => ({
  schemaVersion: "1.0",
  stt: { status: { provider: "faster-whisper", mode: "local", state: "ready" }, locales },
  tts: { status: { provider: "espeak-ng", mode: "local", state: locales.length ? "ready" : "unavailable" }, locales },
  extraction: { provider: "rules", mode: "local", state: "ready" },
  fixturesAvailable: true,
  externalProvidersAllowed: false,
  limits: { maxUploadBytes: 1024, maxConsultationSeconds: 120, maxCommandSeconds: 30, maxSpeakChars: 500 },
});
const wav = () => new Response(new Uint8Array([82, 73, 70, 70]), { headers: { "content-type": "audio/wav" } });

type Gate = { promise: Promise<Response>; open: () => void };
function gate(make: () => Response): Gate {
  let open!: () => void;
  const promise = new Promise<Response>((r) => (open = () => r(make())));
  return { promise, open };
}

function setup(opts: { locales?: string[]; speak?: () => Promise<Response>; capsGate?: Gate; play?: () => Promise<void> } = {}) {
  const views: ReadAloudView[] = [];
  const audios: FakeAudio[] = [];
  const spoken: { text: string; locale: string }[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (url, init) => {
    if (url === "/api/capabilities") return opts.capsGate ? opts.capsGate.promise : Response.json(caps(opts.locales ?? ["en-IN", "ml-IN", "hi-IN"]));
    spoken.push(JSON.parse(String(init?.body)));
    return opts.speak ? opts.speak() : wav();
  });
  const ra = new ReadAloud({
    fetch,
    createAudio: () => {
      const a = new FakeAudio(opts.play ?? (() => Promise.resolve()));
      audios.push(a);
      return a;
    },
    createUrl: () => "blob:1",
    revokeUrl: () => {},
    onView: (v) => views.push(v),
  });
  const m = new SessionManager("33333333-3333-4333-8333-333333333333");
  const guard = <T,>(s: Parameters<typeof m.guard>[0], w: Promise<T>) => m.guard(s, w);
  return { ra, m, guard, views, audios, spoken, fetch, view: () => ra.current() };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("ReadAloud playback", () => {
  it("shows exactly the text it sends to speech as the caption", async () => {
    for (const l of LOCALES) {
      const t = setup();
      const p = prop(FULL);
      await t.ra.play(p, l, 2, t.m.current(), t.guard);
      expect(t.spoken).toHaveLength(1);
      expect(t.view().caption).toEqual(readback(p, l, 2));
      expect(t.spoken[0]).toEqual({ text: t.view().caption!.text, locale: l });
      expect(t.view().state).toBe("playing");
      t.audios[0].onended!(new Event("ended"));
      expect(t.view().state).toBe("idle");
      expect(t.view().stale).toBe(false);
    }
  });

  it("falls back to English with a note when the locale voice is unavailable", async () => {
    const t = setup({ locales: ["en-IN"] });
    const p = prop(FULL);
    await t.ra.play(p, "ml-IN", 2, t.m.current(), t.guard);
    expect(t.view().note).toBe("Malayalam voice is not available here. Reading in English.");
    expect(t.view().caption).toEqual(readback(p, "en-IN", 2));
    expect(t.spoken[0]).toEqual({ text: t.view().caption!.text, locale: "en-IN" });
  });

  it("says speech is unavailable and keeps the text when no voice is ready", async () => {
    const t = setup({ locales: [] });
    await t.ra.play(prop(FULL), "en-IN", 2, t.m.current(), t.guard);
    expect(t.spoken).toHaveLength(0);
    expect(t.view().state).toBe("error");
    expect(t.view().caption?.text).toContain("Metformin");
  });

  it("offers Play when the browser blocks autoplay", async () => {
    let blocked = true;
    const t = setup({ play: () => (blocked ? Promise.reject(new DOMException("no", "NotAllowedError")) : Promise.resolve()) });
    await t.ra.play(prop(FULL), "en-IN", 2, t.m.current(), t.guard);
    expect(t.view().state).toBe("blocked");
    blocked = false;
    await t.ra.resume();
    expect(t.view().state).toBe("playing");
  });

  it("stops and marks the caption stale after an edit", async () => {
    const t = setup();
    const p = prop(FULL);
    await t.ra.play(p, "en-IN", 2, t.m.current(), t.guard);
    t.ra.sync(readback(p, "en-IN", 2).key);
    expect(t.view().stale).toBe(false);
    t.ra.sync(readbackKey(prop({ ...FULL, doseValue: "2" }), 2));
    expect(t.audios[0].playing).toBe(false);
    expect(t.view()).toMatchObject({ state: "idle", stale: true });
  });

  it("marks the caption stale when the transcript revision changes", async () => {
    const t = setup();
    const p = prop(FULL);
    await t.ra.play(p, "en-IN", 2, t.m.current(), t.guard);
    t.ra.sync(readbackKey(p, 3));
    expect(t.view().stale).toBe(true);
  });

  it("drops a late speech response after an edit", async () => {
    const g = gate(wav);
    const t = setup({ speak: () => g.promise });
    const p = prop(FULL);
    const done = t.ra.play(p, "en-IN", 2, t.m.current(), t.guard);
    await flush();
    expect(t.spoken).toHaveLength(1);
    t.ra.sync(readbackKey(prop({ ...FULL, name: "Metformin SR" }), 2));
    g.open();
    await done;
    expect(t.audios).toHaveLength(0);
    expect(t.view()).toMatchObject({ state: "idle", stale: true });
  });

  it("drops a late capabilities or speech response after a session change", async () => {
    const cg = gate(() => Response.json(caps(["en-IN"])));
    const a = setup({ capsGate: cg });
    const pa = a.ra.play(prop(FULL), "en-IN", 2, a.m.current(), a.guard);
    a.m.switchTo("44444444-4444-4444-8444-444444444444");
    a.ra.reset();
    cg.open();
    await pa;
    expect(a.spoken).toHaveLength(0);
    expect(a.audios).toHaveLength(0);

    const sg = gate(wav);
    const b = setup({ speak: () => sg.promise });
    const pb = b.ra.play(prop(FULL), "en-IN", 2, b.m.current(), b.guard);
    await flush();
    expect(b.spoken).toHaveLength(1);
    b.m.switchTo("44444444-4444-4444-8444-444444444444");
    sg.open();
    await pb;
    expect(b.audios).toHaveLength(0);
    b.ra.reset();
    expect(b.view()).toMatchObject({ state: "idle", stale: true });
  });
});

describe("reading aloud cannot mutate", () => {
  const WRITES = ["add", "put", "delete", "clear"] as const;
  const REPOS = [PlanRepository, DoseRepository, ProfileRepository, ConsultationRepository, NoteRepository, ObservationRepository, SymptomRepository];

  async function dump(db: IDBDatabase) {
    const out: Record<string, unknown[]> = {};
    for (const name of Array.from(db.objectStoreNames)) {
      out[name] = await new Promise<unknown[]>((resolve) => {
        const r = db.transaction(name, "readonly").objectStore(name).getAll();
        r.onsuccess = () => resolve(r.result);
      });
    }
    return out;
  }

  afterEach(() => vi.restoreAllMocks());

  it("leaves every store identical and calls no write across play, stop, finish, block and stale", async () => {
    const db = await openDb(new IDBFactory());
    await new ProfileRepository(db).seedDemo();
    const before = await dump(db);
    expect(before.profiles.length).toBeGreaterThan(0);
    const spies = [
      ...WRITES.map((k) => vi.spyOn(IDBObjectStore.prototype, k)),
      ...REPOS.flatMap((R) =>
        Object.getOwnPropertyNames(R.prototype)
          .filter((k) => k !== "constructor" && typeof (R.prototype as unknown as Record<string, unknown>)[k] === "function")
          .map((k) => vi.spyOn(R.prototype as never, k as never)),
      ),
    ];
    const p = deepFreeze(prop(FULL, { name: ev("Metformin") }));
    let blocked = false;
    const t = setup({ play: () => (blocked ? Promise.reject(new DOMException("no", "NotAllowedError")) : Promise.resolve()) });
    for (const l of LOCALES) {
      await t.ra.play(p, l, 2, t.m.current(), t.guard);
      t.audios.at(-1)!.onended!(new Event("ended"));
      await t.ra.play(p, l, 2, t.m.current(), t.guard);
      t.ra.stop();
      blocked = true;
      await t.ra.play(p, l, 2, t.m.current(), t.guard);
      blocked = false;
      await t.ra.resume();
      t.ra.sync(readbackKey(p, 3));
      t.ra.reset();
    }
    expect(t.spoken.length).toBeGreaterThan(0);
    expect(await dump(db)).toEqual(before);
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });

  it("gives playback code no path to repositories or verification state", () => {
    for (const f of ["../lib/voice/readaloud.ts", "../lib/plan/readback.ts", "../components/receipt/ReadAloud.tsx"]) {
      const src = readFileSync(fileURLToPath(new URL(f, import.meta.url)), "utf-8");
      expect(src).not.toMatch(/lib\/db|useProfiles|setAttested|setChecks|setMethod|applyMedication|correctMedication/);
    }
  });
});
