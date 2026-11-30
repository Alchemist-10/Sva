// #26: start each operation under profile A, switch to profile B before the
// delayed response settles, then let it settle. Nothing from A may be shown or
// returned for B, no playback may start, and no store may change.
import type { TranscriptRevision } from "@sva/contracts";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type PendingChoice, resolveChoice } from "../lib/ayu/answer";
import { askAyu } from "../lib/ayu/ask";
import { suggestMedications } from "../lib/consultation/extract";
import type { StoredRevision } from "../lib/consultation/model";
import { editSegment, newSegment } from "../lib/consultation/segments";
import { ConsultationRepository } from "../lib/db/consultations";
import { DoseRepository, ReportRejected } from "../lib/db/doses";
import { openDb } from "../lib/db/idb";
import { ObservationRepository } from "../lib/db/observations";
import { ApplyRejected, type MedicationPlan, PlanRepository } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { SnoozeRejected } from "../lib/db/snoozes";
import { SymptomRepository } from "../lib/db/symptoms";
import { buildProposal, candidateRecord, EMPTY_FORM, evidenceFromSelection, type MedField, MED_FIELDS, type MedForm } from "../lib/plan/medication";
import { draftObservation } from "../lib/plan/observation";
import { todaysOccurrences } from "../lib/plan/occurrences";
import { draftSymptom } from "../lib/plan/symptom";
import { type Session, SessionManager, StaleSessionError } from "../lib/session/session";
import { type AudioLike, SpeechPlayer } from "../lib/voice/player";
import { ReadAloud } from "../lib/voice/readaloud";
import { ConsultationRecorder, type Deps, type RecorderLike } from "../lib/voice/recorder";

const [A, B] = DEMO_PROFILES.map((p) => p.id);
const TZ = "Asia/Kolkata";
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(Date.parse("2026-11-30T00:00:00Z") + (h * 60 + m - 330) * 60_000);
};
const NOW = at("10:00");

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

// A fetch that honours its abort signal like the browser's, with replies released by the test.
function gatedFetch() {
  const calls: { url: string; init?: RequestInit; reply: ReturnType<typeof deferred<Response>> }[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>((url, init) => {
    const reply = deferred<Response>();
    calls.push({ url: String(url), init, reply });
    init?.signal?.addEventListener("abort", () => reply.reject(new DOMException("aborted", "AbortError")), { once: true });
    return reply.promise;
  });
  return { fetch, calls };
}

class FakeAudio implements AudioLike {
  src = "";
  onended: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event | string) => void) | null = null;
  playing = false;
  play = vi.fn(async () => {
    this.playing = true;
  });
  pause = vi.fn(() => {
    this.playing = false;
  });
}
const wav = () => new Response(new Uint8Array([82, 73, 70, 70]), { headers: { "content-type": "audio/wav" } });

async function dump(db: IDBDatabase) {
  const out: Record<string, unknown[]> = {};
  // "meta" holds the active profile id, which the switch itself changes.
  for (const name of Array.from(db.objectStoreNames).filter((n) => n !== "meta")) {
    out[name] = await new Promise<unknown[]>((resolve) => {
      const r = db.transaction(name, "readonly").objectStore(name).getAll();
      r.onsuccess = () => resolve(r.result);
    });
  }
  return out;
}

const DOCTOR = "Continue metformin 500 milligram tablets. Take one tablet after breakfast every day.";
const FORM: MedForm = { ...EMPTY_FORM, name: "metformin", strengthValue: "500", doseValue: "1", frequency: "daily", mealRelation: "after", meal: "breakfast" };
const QUOTES: Partial<Record<MedField, string>> = { name: "metformin", strength: "500 milligram", dose: "one tablet", frequency: "every day", mealTiming: "after breakfast" };

const PLAN: MedicationPlan = {
  id: "7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10:v1",
  profileId: A,
  candidateId: "7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10",
  candidateVersion: 1,
  consultationId: "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c99",
  transcriptRevision: 2,
  nameRaw: "metformin",
  strength: { value: 500, unit: "mg", raw: "500 mg" },
  dose: { value: 1, unit: "tablet", raw: "1 tablet" },
  frequency: "daily",
  weekday: null,
  mealTiming: { relation: "after", meal: "breakfast" },
  explicitTimes: null,
  startDate: null,
  endDate: null,
  status: "active",
  verification: { method: "prescription_checked", verifiedAt: "2026-11-30T04:00:00Z", attestedFields: [] },
  provenance: { transcriptRetained: true, quotes: [] },
  createdAt: "2026-11-30T04:00:00Z",
};

// Profile A active, one active plan for A, a retained transcript for A with a doctor-labeled paragraph.
async function world() {
  const db = await openDb(new IDBFactory());
  const profiles = new ProfileRepository(db);
  await profiles.seedDemo();
  await profiles.setActive(A);
  await new Promise<void>((r) => {
    const t = db.transaction("medicationPlans", "readwrite");
    t.objectStore("medicationPlans").add(PLAN);
    t.oncomplete = () => r();
  });
  const consultations = new ConsultationRepository(db);
  const { draft, revision } = await consultations.create({ profileId: A, source: "manual", fixtureId: null, locale: "en-IN", segments: [newSegment(DOCTOR)] });
  const r2 = await consultations.addRevision(A, draft.id, 1, [editSegment(revision.segments[0], DOCTOR, "doctor")]);
  const { savedAt: _s, ...t } = r2 as StoredRevision;
  void _s;
  const m = new SessionManager(A);
  // Same order as ProfileProvider.switchProfile: store the active profile, then rotate the session.
  const switchToB = async () => {
    await profiles.setActive(B);
    m.switchTo(B);
  };
  const occurrence = todaysOccurrences([PLAN], [], {}, NOW, TZ)[0];
  return { db, m, switchToB, t: t as TranscriptRevision, occurrence, plans: new PlanRepository(db, () => NOW), doses: new DoseRepository(db) };
}

function verifiedRecord(t: TranscriptRevision) {
  const seg = t.segments[0];
  const evidence = Object.fromEntries(
    Object.entries(QUOTES).map(([k, q]) => {
      const i = seg.text.indexOf(q!);
      return [k, evidenceFromSelection(seg.text, i, i + q!.length, seg.id, t.revision)!];
    }),
  );
  const p = buildProposal("8b9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10", FORM, evidence);
  if (!p.success) throw p.error;
  const v = { method: "prescription_checked" as const, verifiedAt: NOW.toISOString(), attestedFields: [...MED_FIELDS] };
  return { proposal: p.data, record: candidateRecord(t, p.data, 1, v) };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("pending confirmations prepared under A (#26)", () => {
  it("a dose report preview from A is dropped after the switch and never writes", async () => {
    const w = await world();
    const before = await dump(w.db);
    const prepared = w.m.current();
    await w.switchToB();
    const write = vi.fn((pid: string) => w.doses.report({ activeProfileId: pid, occurrenceId: w.occurrence.id, status: "taken", now: NOW }));
    await expect(w.m.commit(prepared, write)).rejects.toBeInstanceOf(StaleSessionError);
    expect(write).not.toHaveBeenCalled();
    // The new profile with the old dose, or the old profile after the switch, is rejected by the repository too.
    await expect(w.doses.report({ activeProfileId: B, occurrenceId: w.occurrence.id, status: "taken", now: NOW })).rejects.toBeInstanceOf(ReportRejected);
    await expect(w.doses.report({ activeProfileId: A, occurrenceId: w.occurrence.id, status: "taken", now: NOW })).rejects.toMatchObject({ reason: "profile is not the active profile" });
    expect(await dump(w.db)).toEqual(before);
  });

  it("a report confirmed under A whose write is delayed past the switch fails and is reported as stale", async () => {
    const w = await world();
    const before = await dump(w.db);
    const gate = deferred<void>();
    const seen: string[] = [];
    const pending = w.m.commit(w.m.current(), async (pid) => {
      seen.push(pid);
      await gate.promise;
      return w.doses.report({ activeProfileId: pid, occurrenceId: w.occurrence.id, status: "taken", now: NOW });
    });
    await w.switchToB();
    gate.resolve();
    await expect(pending).rejects.toBeInstanceOf(StaleSessionError);
    expect(seen).toEqual([A]);
    expect(await dump(w.db)).toEqual(before);
    expect(await w.doses.reports(B)).toEqual([]);
  });

  it("a snooze preview from A is dropped, and a delayed snooze write fails", async () => {
    const w = await world();
    const before = await dump(w.db);
    const snooze = (pid: string) =>
      w.doses.snooze({ activeProfileId: pid, occurrenceId: w.occurrence.id, minutes: 15, until: new Date(NOW.getTime() + 15 * 60_000).toISOString(), previewedAt: NOW, now: NOW });
    const prepared = w.m.current();
    const gate = deferred<void>();
    const delayed = w.m.commit(prepared, async (pid) => {
      await gate.promise;
      return snooze(pid);
    });
    await w.switchToB();
    gate.resolve();
    await expect(delayed).rejects.toBeInstanceOf(StaleSessionError);
    await expect(w.m.commit(prepared, snooze)).rejects.toBeInstanceOf(StaleSessionError);
    await expect(snooze(A)).rejects.toMatchObject({ reason: "profile is not the active profile" });
    await expect(snooze(B)).rejects.toBeInstanceOf(SnoozeRejected);
    expect(await dump(w.db)).toEqual(before);
  });

  it("a receipt apply verified under A is dropped after the switch, and a delayed apply fails", async () => {
    const w = await world();
    const { record } = verifiedRecord(w.t);
    const before = await dump(w.db);
    const apply = (pid: string) => w.plans.applyMedication({ activeProfileId: pid, record, transcript: null });
    const prepared = w.m.current();
    const gate = deferred<void>();
    const delayed = w.m.commit(prepared, async (pid) => {
      await gate.promise;
      return apply(pid);
    });
    await w.switchToB();
    gate.resolve();
    await expect(delayed).rejects.toBeInstanceOf(StaleSessionError);
    await expect(w.m.commit(prepared, apply)).rejects.toBeInstanceOf(StaleSessionError);
    await expect(apply(A)).rejects.toMatchObject({ reason: "profile is not the active profile" });
    await expect(apply(B)).rejects.toBeInstanceOf(ApplyRejected);
    expect(await dump(w.db)).toEqual(before);
    expect(await w.plans.listActive(B)).toEqual([]);
  });

  it("measurement and symptom previews from A never save after the switch", async () => {
    const w = await world();
    const obs = draftObservation({ metric: "weight", taskId: null, valueRaw: "61", unit: "kg", unitOther: "", date: "2026-11-30", time: "07:15", context: "", timeZone: TZ }, NOW);
    const sym = draftSymptom({ text: "Mild headache", onset: { kind: "today" }, now: NOW, timeZone: TZ });
    if (!obs.ok || sym.kind !== "draft") throw new Error("fixture");
    const observations = new ObservationRepository(w.db);
    const symptoms = new SymptomRepository(w.db);
    const before = await dump(w.db);
    const prepared = w.m.current();
    const gate = deferred<void>();
    const delayed = w.m.commit(prepared, async (pid) => {
      await gate.promise;
      return observations.record({ activeProfileId: pid, draft: obs.draft, id: crypto.randomUUID(), now: NOW });
    });
    await w.switchToB();
    gate.resolve();
    await expect(delayed).rejects.toBeInstanceOf(StaleSessionError);
    await expect(w.m.commit(prepared, (pid) => symptoms.record({ activeProfileId: pid, draft: sym.draft, id: crypto.randomUUID(), now: NOW }))).rejects.toBeInstanceOf(StaleSessionError);
    expect(await dump(w.db)).toEqual(before);
  });

  it("commits normally while the session is current, for that session's profile", async () => {
    const w = await world();
    const r = await w.m.commit(w.m.current(), (pid) => w.doses.report({ activeProfileId: pid, occurrenceId: w.occurrence.id, status: "taken", now: NOW }));
    expect(r).toMatchObject({ created: true, report: { profileId: A, status: "taken" } });
    await expect(new SessionManager(null).commit(new SessionManager(null).current(), async () => 1)).rejects.toBeInstanceOf(StaleSessionError);
  });
});

// #71: these writes are called with A's id (the consultation UI calls the store
// directly from a session-keyed workspace), held until after the switch to B,
// then run. The repository itself must refuse them and leave every store as it was.
describe("consultation and reminder writes started under A (#71)", () => {
  const writes = (w: Awaited<ReturnType<typeof world>>) => {
    const c = new ConsultationRepository(w.db);
    const id = w.t.consultationId;
    return {
      setReminder: () => w.doses.setReminder(A, PLAN.id, "after-breakfast", "08:45"),
      create: () => c.create({ profileId: A, source: "manual", fixtureId: null, locale: "en-IN", segments: [newSegment("A late draft.")] }),
      addRevision: () => c.addRevision(A, id, 2, [editSegment(w.t.segments[0], `${DOCTOR} Daily.`, "doctor")]),
      discard: () => c.discard(A, id),
    };
  };

  it.each(["setReminder", "create", "addRevision", "discard"] as const)("%s delayed past the switch to B is refused and changes no store", async (k) => {
    const w = await world();
    const before = await dump(w.db);
    const gate = deferred<void>();
    const late = (async () => {
      await gate.promise;
      return writes(w)[k]();
    })();
    await w.switchToB();
    gate.resolve();
    await expect(late).rejects.toThrow("profile is not the active profile");
    expect(await dump(w.db)).toEqual(before);
  });

  it("each write still works while A is the active profile", async () => {
    const w = await world();
    const c = new ConsultationRepository(w.db);
    const run = writes(w);
    await run.setReminder();
    expect(await w.doses.reminderPrefs(A)).toEqual({ [`${PLAN.id}:after-breakfast`]: "08:45" });
    const { draft } = await run.create();
    expect((await c.list(A)).map((d) => d.id)).toContain(draft.id);
    expect((await run.addRevision()).revision).toBe(3);
    await run.discard();
    expect((await c.list(A)).map((d) => d.id)).toEqual([draft.id]);
  });
});

class FakeRecorder implements RecorderLike {
  state: "inactive" | "recording" | "paused" = "inactive";
  ondataavailable: RecorderLike["ondataavailable"] = null;
  onstop: RecorderLike["onstop"] = null;
  onerror: RecorderLike["onerror"] = null;
  readonly mimeType = "audio/ogg;codecs=opus";
  start() {
    this.state = "recording";
  }
  pause() {}
  resume() {}
  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3])], { type: this.mimeType }) } as BlobEvent);
    this.onstop?.(new Event("stop"));
  }
}

describe("voice paths started under A (#26)", () => {
  it("transcription: the upload is aborted, tracks stop and a late transcript is not opened", async () => {
    const m = new SessionManager(A);
    const net = gatedFetch();
    const tracks = [{ stop: vi.fn() }];
    const deps: Deps = {
      getUserMedia: vi.fn(async () => ({ getTracks: () => tracks }) as unknown as MediaStream),
      createRecorder: () => new FakeRecorder(),
      fetch: net.fetch,
      now: () => 0,
      setTimer: () => () => {},
      uuid: () => "00000009-0000-4000-8000-000000000009",
    };
    const rec = new ConsultationRecorder(m.current(), (s) => m.isCurrent(s), "en-IN", deps);
    const opened = vi.fn();
    rec.subscribe((s) => s.phase === "done" && opened(s.result));
    rec.begin();
    rec.attest(true);
    await rec.start();
    rec.stop();
    expect(net.calls).toHaveLength(1);
    m.switchTo(B);
    expect(net.calls[0].init?.signal?.aborted).toBe(true);
    expect(tracks[0].stop).toHaveBeenCalled();
    net.calls[0].reply.resolve(Response.json({ segments: [{ text: "Take one tablet." }] }));
    await flush();
    expect(opened).not.toHaveBeenCalled();
    expect(rec.snapshot()).toMatchObject({ phase: "cancelled", result: null });
  });

  it("extraction: a late suggestion is never returned for the new session", async () => {
    const m = new SessionManager(A);
    const s = m.current();
    const t: TranscriptRevision = { consultationId: "00000003-0000-4000-8000-000000000003", profileId: A, revision: 1, source: "manual", locale: "en-IN", segments: [newSegment(DOCTOR)] };
    // A fetch that ignores the abort: the session guard alone must drop the reply.
    const reply = deferred<Response>();
    vi.stubGlobal("fetch", vi.fn(() => reply.promise));
    const pending = m.guard(s, suggestMedications(t, { sessionId: crypto.randomUUID(), consultationAt: NOW.toISOString(), timezone: TZ, signal: s.signal }));
    m.switchTo(B);
    expect(s.signal.aborted).toBe(true);
    reply.resolve(Response.json({ schemaVersion: "1.0", requestId: "00000001-0000-4000-8000-000000000001", revision: 1, mode: "rules", candidates: [], warnings: [] }));
    await expect(pending).rejects.toBeInstanceOf(StaleSessionError);
  });

  it("readback: late capabilities and speech replies start no playback, and playing audio stops on the switch", async () => {
    const w = await world();
    const { proposal } = verifiedRecord(w.t);
    const before = await dump(w.db);
    const net = gatedFetch();
    const audios: FakeAudio[] = [];
    const make = () =>
      new ReadAloud({
        fetch: net.fetch,
        createAudio: () => {
          const a = new FakeAudio();
          audios.push(a);
          return a;
        },
        createUrl: () => "blob:1",
        revokeUrl: () => {},
        onView: () => {},
      });
    const guard = <T,>(s: Session, p: Promise<T>) => w.m.guard(s, p);
    const caps = { schemaVersion: "1.0", stt: { status: { provider: "faster-whisper", mode: "local", state: "ready" }, locales: ["en-IN"] }, tts: { status: { provider: "espeak-ng", mode: "local", state: "ready" }, locales: ["en-IN"] }, extraction: { provider: "rules", mode: "local", state: "ready" }, fixturesAvailable: true, externalProvidersAllowed: false, limits: { maxUploadBytes: 1024, maxConsultationSeconds: 120, maxCommandSeconds: 30, maxSpeakChars: 500 } };

    // 1. Capabilities still pending at the switch.
    const ra1 = make();
    const p1 = ra1.play(proposal, "en-IN", w.t.revision, w.m.current(), guard);
    await flush();
    await w.switchToB();
    net.calls[0].reply.resolve(Response.json(caps));
    await p1;
    expect(net.calls.map((c) => c.url)).toEqual(["/api/capabilities"]);
    expect(audios).toHaveLength(0);

    // 2. Speech pending at the switch (no reset() from a component).
    const m2 = new SessionManager(A);
    const ra2 = make();
    const p2 = ra2.play(proposal, "en-IN", w.t.revision, m2.current(), (s, p) => m2.guard(s, p));
    await flush();
    net.calls[1].reply.resolve(Response.json(caps));
    await flush();
    expect(net.calls[2].url).toBe("/api/speak");
    m2.switchTo(B);
    net.calls[2].reply.resolve(wav());
    await p2;
    expect(audios).toHaveLength(0);

    // 3. Already playing at the switch: the session signal pauses it.
    const m3 = new SessionManager(A);
    const ra3 = make();
    const p3 = ra3.play(proposal, "en-IN", w.t.revision, m3.current(), (s, p) => m3.guard(s, p));
    await flush();
    net.calls[3].reply.resolve(Response.json(caps));
    await flush();
    net.calls[4].reply.resolve(wav());
    await p3;
    expect(audios).toHaveLength(1);
    expect(audios[0].playing).toBe(true);
    m3.switchTo(B);
    expect(audios[0].pause).toHaveBeenCalled();
    expect(audios[0].playing).toBe(false);
    expect(audios[0].play).toHaveBeenCalledTimes(1);
    expect(ra3.current().state).toBe("idle");
    expect(await dump(w.db)).toEqual(before);
  });

  it("Ask Ayu: a late intent is dropped, its reply is never spoken and a pending choice cannot be answered", async () => {
    const w = await world();
    const before = await dump(w.db);
    const s = w.m.current();
    const net = gatedFetch();
    const asked = askAyu("what is due today", "en-IN", s.id, s.signal, { fetch: net.fetch });
    await flush();
    const pending: PendingChoice = { sessionId: s.id, profileId: A, options: [{ id: "c1", label: "30 November 2026" } as never, { id: "c2", label: "1 November 2026" } as never] };
    expect(resolveChoice(pending, w.m.current(), "1")).not.toBeNull();

    // A speech reply for A already playing when the switch happens.
    const audios: FakeAudio[] = [];
    const player = new SpeechPlayer({
      fetch: net.fetch,
      createAudio: () => {
        const a = new FakeAudio();
        audios.push(a);
        return a;
      },
      createUrl: () => "blob:1",
      revokeUrl: () => {},
      onState: () => {},
    });
    const spoken = player.speak("Meera has 1 dose today.", "en-IN", s.signal);
    await flush();
    net.calls[1].reply.resolve(wav());
    await spoken;
    expect(audios[0].playing).toBe(true);

    await w.switchToB();
    net.calls[0].reply.resolve(Response.json({ schemaVersion: "1.0", requestId: "00000001-0000-4000-8000-000000000001", result: { intent: "QUERY_TODAY", slots: {} } }));
    expect(await asked).toEqual({ kind: "aborted" });
    expect(audios[0].pause).toHaveBeenCalled();
    expect(audios[0].playing).toBe(false);
    expect(resolveChoice(pending, w.m.current(), "1")).toBeNull();

    // Speaking with the old session's signal after the switch starts nothing.
    const calls = net.calls.length;
    await player.speak("Meera has 1 dose today.", "en-IN", s.signal);
    expect(net.calls).toHaveLength(calls);
    expect(audios).toHaveLength(1);
    expect(audios[0].play).toHaveBeenCalledTimes(1);
    expect(await dump(w.db)).toEqual(before);
  });

  it("no repository write is reached from the voice paths", async () => {
    const spy = (["add", "put", "delete", "clear"] as const).map((k) => vi.spyOn(IDBObjectStore.prototype, k));
    const m = new SessionManager(A);
    const s = m.current();
    const net = gatedFetch();
    const asked = askAyu("what is due today", "en-IN", s.id, s.signal, { fetch: net.fetch });
    m.switchTo(B);
    expect(await asked).toEqual({ kind: "aborted" });
    for (const x of spy) expect(x).not.toHaveBeenCalled();
  });
});
