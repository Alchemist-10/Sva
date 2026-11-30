import type { TranscriptRevision } from "@sva/contracts";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryDraftStore } from "../lib/consultation/memoryStore";
import type { DraftStore, StoredRevision } from "../lib/consultation/model";
import { editSegment, newSegment } from "../lib/consultation/segments";
import { ConsultationRepository } from "../lib/db/consultations";
import { openDb } from "../lib/db/idb";
import { ApplyRejected, MedicationPlan, PlanRepository, planIdFor } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { buildProposal, candidateRecord, EMPTY_FORM, evidenceFromSelection, MED_FIELDS, type MedForm, type Verification } from "../lib/plan/medication";
import { DoseRepository } from "../lib/db/doses";
import { earlierVersionReport, todaysOccurrences } from "../lib/plan/occurrences";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const TZ = "Asia/Kolkata";
const ID = "7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10";
const DOCTOR = "Continue metformin 500 milligram tablets. Take one tablet after breakfast every day.";
const FORM: MedForm = { ...EMPTY_FORM, name: "metformin", strengthValue: "500", doseValue: "1", frequency: "daily", mealRelation: "after", meal: "breakfast" };
const QUOTES = { name: "metformin", strength: "500 milligram", dose: "one tablet", frequency: "every day", mealTiming: "after breakfast" };
const V1: Verification = { method: "prescription_checked", verifiedAt: "2026-11-30T04:00:00Z", attestedFields: [...MED_FIELDS] };
const V2: Verification = { ...V1, verifiedAt: "2026-11-30T05:00:00Z" };
const V3: Verification = { ...V1, verifiedAt: "2026-11-30T06:00:00Z" };

async function world(retain: boolean) {
  const f = new IDBFactory();
  const db = await openDb(f);
  await new ProfileRepository(db).seedDemo();
  await new ProfileRepository(db).setActive(MEERA);
  const store: DraftStore = retain ? new ConsultationRepository(db) : new MemoryDraftStore();
  const { draft, revision } = await store.create({ profileId: MEERA, source: "manual", fixtureId: null, locale: "en-IN", segments: [newSegment(DOCTOR)] });
  const r2 = await store.addRevision(MEERA, draft.id, 1, [editSegment(revision.segments[0], DOCTOR, "doctor")]);
  const { savedAt: _s, ...t } = r2 as StoredRevision;
  void _s;
  const clock = { now: new Date("2026-11-30T04:05:00Z") };
  return { f, db, store, draft, t: t as TranscriptRevision, clock, plans: new PlanRepository(db, () => clock.now) };
}
type World = Awaited<ReturnType<typeof world>>;

function record(t: TranscriptRevision, version: number, v: Verification, form = FORM) {
  const seg = t.segments[0];
  const ev = Object.fromEntries(
    Object.entries(QUOTES).map(([k, q]) => [k, evidenceFromSelection(seg.text, seg.text.indexOf(q), seg.text.indexOf(q) + q.length, seg.id, t.revision)!]),
  );
  const p = buildProposal(ID, form, ev);
  if (!p.success) throw p.error;
  return candidateRecord(t, p.data, version, v);
}

const all = (db: IDBDatabase, s: string) =>
  new Promise<unknown[]>((r) => (db.transaction(s).objectStore(s).getAll().onsuccess = (e) => r((e.target as IDBRequest<unknown[]>).result)));

// v1 applied at 04:05 UTC (09:35 Kolkata); a correction verified at 05:00 is saved at 05:05.
async function appliedV1(w: World) {
  const transcript = w.store.retained ? null : w.t;
  await w.plans.applyMedication({ activeProfileId: MEERA, record: record(w.t, 1, V1), transcript });
  w.clock.now = new Date("2026-11-30T05:05:00Z");
  return transcript;
}

const correct = (w: World, rec: unknown, transcript: TranscriptRevision | null, active = MEERA) =>
  w.plans.correctMedication({ activeProfileId: active, record: rec as never, transcript });

async function expectUnchanged(w: World) {
  const rows = (await all(w.db, "medicationPlans")) as MedicationPlan[];
  expect(rows.map((p) => [p.id, p.status])).toEqual([[planIdFor(ID, 1), "active"]]);
  expect(((await all(w.db, "candidates")) as { version: number }[]).map((c) => c.version)).toEqual([1]);
}

afterEach(() => vi.restoreAllMocks());

describe("correcting an applied medication", () => {
  it("retires v1, keeps it as history, activates v2 and never overlaps today's doses", async () => {
    const w = await world(true);
    const transcript = await appliedV1(w);
    const res = await correct(w, record(w.t, 2, V2, { ...FORM, doseValue: "2" }), transcript);
    expect(res.created).toBe(true);
    expect(res.plan).toMatchObject({ id: planIdFor(ID, 2), candidateVersion: 2, status: "active", dose: { value: 2 } });
    expect(res.replaced).toMatchObject({ id: planIdFor(ID, 1), status: "superseded", supersededBy: planIdFor(ID, 2), supersededAt: "2026-11-30T05:05:00.000Z" });
    w.db.close();

    const db = await openDb(w.f);
    const rows = ((await all(db, "medicationPlans")) as unknown[]).map((r) => MedicationPlan.parse(r));
    expect(rows.map((p) => [p.id, p.status, p.dose.value])).toEqual([
      [planIdFor(ID, 1), "superseded", 1],
      [planIdFor(ID, 2), "active", 2],
    ]);
    expect(await all(db, "candidates")).toMatchObject([{ version: 2, state: "applied", verification: V2 }]);
    const active = await new PlanRepository(db).listActive(MEERA);
    expect(active.map((p) => p.id)).toEqual([planIdFor(ID, 2)]);
    const now = new Date("2026-11-30T06:00:00Z");
    const fromActive = todaysOccurrences(active, [], {}, now, TZ);
    expect(fromActive.map((o) => o.id)).toEqual([`${planIdFor(ID, 2)}:2026-11-30:after-breakfast`]);
    expect(todaysOccurrences(rows, [], {}, now, TZ)).toEqual(fromActive);
  });

  it("a repeated confirmation of v2 returns the stored plan and writes nothing", async () => {
    const w = await world(false);
    const transcript = await appliedV1(w);
    const rec = record(w.t, 2, V2);
    const first = await correct(w, rec, transcript);
    const before = [await all(w.db, "medicationPlans"), await all(w.db, "candidates")];
    w.clock.now = new Date("2026-11-30T07:00:00Z");
    const again = await correct(w, rec, transcript);
    expect(again).toEqual({ plan: first.plan, replaced: null, created: false });
    expect([await all(w.db, "medicationPlans"), await all(w.db, "candidates")]).toEqual(before);
  });

  it("rejects stale versions: equal, skipped, or an older one after a newer correction", async () => {
    const w = await world(true);
    await appliedV1(w);
    await expect(correct(w, record(w.t, 1, V2), null)).rejects.toBeInstanceOf(ApplyRejected);
    await expect(correct(w, record(w.t, 3, V2), null)).rejects.toBeInstanceOf(ApplyRejected);
    await expectUnchanged(w);

    await correct(w, record(w.t, 2, V2), null);
    w.clock.now = new Date("2026-11-30T06:05:00Z");
    await correct(w, record(w.t, 3, V3, { ...FORM, doseValue: "2" }), null);
    await expect(correct(w, record(w.t, 2, V2), null)).rejects.toBeInstanceOf(ApplyRejected);
    await expect(w.plans.applyMedication({ activeProfileId: MEERA, record: record(w.t, 1, V1), transcript: null })).rejects.toBeInstanceOf(ApplyRejected);
    expect((await w.plans.listActive(MEERA)).map((p) => p.id)).toEqual([planIdFor(ID, 3)]);
  });

  it("applyMedication still rejects a higher version of an applied candidate", async () => {
    const w = await world(true);
    await appliedV1(w);
    await expect(w.plans.applyMedication({ activeProfileId: MEERA, record: record(w.t, 2, V2), transcript: null })).rejects.toBeInstanceOf(ApplyRejected);
    await expectUnchanged(w);
  });

  it("rejects evidence from a stale transcript revision", async () => {
    const w = await world(true);
    await appliedV1(w);
    await w.store.addRevision(MEERA, w.draft.id, 2, [editSegment(w.t.segments[0], DOCTOR + " Recheck sugar.", "doctor")]);
    await expect(correct(w, record(w.t, 2, V2), null)).rejects.toBeInstanceOf(ApplyRejected);
    await expectUnchanged(w);

    const s = await world(false);
    await appliedV1(s);
    const older = { ...s.t, revision: 1 };
    await expect(correct(s, record(older, 2, V2), older)).rejects.toThrow("evidence is not from the current transcript revision");
    await expectUnchanged(s);
  });

  it("rejects the v1 verification reused for the v2 values", async () => {
    const w = await world(true);
    await appliedV1(w);
    await expect(correct(w, record(w.t, 2, V1, { ...FORM, doseValue: "2" }), null)).rejects.toThrow("attested again");
    const pending = { ...record(w.t, 2, V2), state: "needs_review", verification: null };
    await expect(correct(w, pending, null)).rejects.toBeInstanceOf(ApplyRejected);
    await expectUnchanged(w);
  });

  it("a failed transaction keeps v1 active and writes no v2 rows", async () => {
    const w = await world(true);
    await appliedV1(w);
    const add = IDBObjectStore.prototype.add;
    vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["add"]>) {
      if (this.name === "medicationPlans") throw new Error("disk full");
      return add.apply(this, args);
    });
    await expect(correct(w, record(w.t, 2, V2), null)).rejects.toThrow("disk full");
    vi.restoreAllMocks();
    await expectUnchanged(w);
    expect((await w.plans.listActive(MEERA)).map((p) => p.id)).toEqual([planIdFor(ID, 1)]);
  });

  it("rejects a correction for another profile", async () => {
    const w = await world(true);
    await appliedV1(w);
    const rec = record(w.t, 2, V2);
    await expect(correct(w, rec, null, ARJUN)).rejects.toBeInstanceOf(ApplyRejected);
    await expect(correct(w, { ...rec, profileId: ARJUN }, null, ARJUN)).rejects.toBeInstanceOf(ApplyRejected);
    await expectUnchanged(w);
  });

  it("reads plan rows written before corrections existed", () => {
    const old = {
      id: planIdFor(ID, 1),
      profileId: MEERA,
      candidateId: ID,
      candidateVersion: 1,
      consultationId: "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c99",
      transcriptRevision: 2,
      nameRaw: "metformin",
      strength: null,
      dose: { value: 1, unit: "tablet", raw: "1 tablet" },
      frequency: "daily",
      weekday: null,
      mealTiming: { relation: "after", meal: "breakfast" },
      explicitTimes: null,
      startDate: null,
      endDate: null,
      status: "active",
      verification: V1,
      provenance: { transcriptRetained: true, quotes: [] },
      createdAt: "2026-11-30T04:00:00Z",
    };
    expect(MedicationPlan.safeParse(old).success).toBe(true);
  });
});

describe("a correction and what the user already did today", () => {
  const occ = (v: number, slot: string) => `${planIdFor(ID, v)}:2026-11-30:${slot}`;

  it("carries today's report, snooze and reminder time to v2 when the slot is unchanged", async () => {
    const w = await world(true);
    const transcript = await appliedV1(w);
    const doses = new DoseRepository(w.db);
    await doses.setReminder(MEERA, planIdFor(ID, 1), "after-breakfast", "10:00");
    await doses.report({ activeProfileId: MEERA, occurrenceId: occ(1, "after-breakfast"), status: "taken", now: w.clock.now });
    await correct(w, record(w.t, 2, V2, { ...FORM, doseValue: "2" }), transcript);

    const reports = await doses.reports(MEERA);
    expect(reports.map((r) => [r.id, r.status]).sort()).toEqual([
      [occ(1, "after-breakfast"), "taken"],
      [occ(2, "after-breakfast"), "taken"],
    ]);
    expect(await all(w.db, "doseReports")).toContainEqual(expect.objectContaining({ id: occ(2, "after-breakfast"), carriedFrom: occ(1, "after-breakfast") }));
    expect(await doses.reminderPrefs(MEERA)).toMatchObject({ [`${planIdFor(ID, 2)}:after-breakfast`]: "10:00" });
    const active = await w.plans.listActive(MEERA);
    const [o] = todaysOccurrences(active, reports, await doses.reminderPrefs(MEERA), w.clock.now, TZ);
    expect(o).toMatchObject({ id: occ(2, "after-breakfast"), state: "taken", reminderTime: "10:00", reminderChosen: true });
  });

  it("carries nothing when the slot changed and shows the earlier report instead of a plain Due", async () => {
    const w = await world(true);
    const transcript = await appliedV1(w);
    const doses = new DoseRepository(w.db);
    await doses.setReminder(MEERA, planIdFor(ID, 1), "after-breakfast", "10:00");
    await doses.report({ activeProfileId: MEERA, occurrenceId: occ(1, "after-breakfast"), status: "skipped", now: w.clock.now });
    await correct(w, record(w.t, 2, V2, { ...FORM, meal: "lunch" }), transcript);

    const reports = await doses.reports(MEERA);
    expect(reports.map((r) => r.id)).toEqual([occ(1, "after-breakfast")]);
    expect(Object.keys(await doses.reminderPrefs(MEERA))).toEqual([`${planIdFor(ID, 1)}:after-breakfast`]);
    const active = await w.plans.listActive(MEERA);
    const [o] = todaysOccurrences(active, reports, {}, w.clock.now, TZ);
    expect(o).toMatchObject({ planId: planIdFor(ID, 2), state: "upcoming" });
    expect(earlierVersionReport(o, active[0], reports)).toMatchObject({ id: occ(1, "after-breakfast"), status: "skipped" });
    expect(earlierVersionReport(o, active[0], [])).toBeNull();
  });

  it("never warns from another medicine, another day or the same version", () => {
    const plan = { id: planIdFor(ID, 2), candidateId: ID } as MedicationPlan;
    const o = { id: occ(2, "11:00"), planId: plan.id, date: "2026-11-30", state: "due" } as never;
    const r = (id: string) => ({ id, profileId: MEERA, status: "taken" as const });
    expect(earlierVersionReport(o, plan, [r(`other-${ID}:v1:2026-11-30:11:00`)])).toBeNull();
    expect(earlierVersionReport(o, plan, [r(`${ID}:v1:2026-11-29:after-breakfast`)])).toBeNull();
    expect(earlierVersionReport(o, plan, [r(occ(2, "11:00"))])).toBeNull();
    expect(earlierVersionReport(o, plan, [r(`${ID}:v1:2026-11-30:after-breakfast`)])).not.toBeNull();
  });
});
