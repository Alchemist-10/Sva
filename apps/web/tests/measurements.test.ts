import type { TranscriptRevision } from "@sva/contracts";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { MemoryDraftStore } from "../lib/consultation/memoryStore";
import type { DraftStore, StoredRevision } from "../lib/consultation/model";
import { editSegment, newSegment } from "../lib/consultation/segments";
import { ConsultationRepository } from "../lib/db/consultations";
import { openDb } from "../lib/db/idb";
import { ApplyRejected, PlanRepository } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { buildMeasurement, measurementBlockers, MS_FIELDS, type MsField, type MsForm } from "../lib/plan/measurement";
import { candidateRecord, evidenceFromSelection, type Verification } from "../lib/plan/medication";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const DOCTOR = "Check fasting blood glucose every morning. Return for a follow-up in two weeks.";
const ALL: Verification = { method: "prescription_checked", verifiedAt: "2026-11-30T10:00:00Z", attestedFields: [...MS_FIELDS] };
const FORM: MsForm = { metric: "fasting blood glucose", frequency: "daily", timing: "every morning" };
const QUOTES: Partial<Record<MsField, string>> = { metric: "fasting blood glucose", frequency: "every morning", timing: "every morning" };

async function world(retain: boolean) {
  const f = new IDBFactory();
  const db = await openDb(f);
  await new ProfileRepository(db).seedDemo();
  await new ProfileRepository(db).setActive(MEERA);
  const store: DraftStore = retain ? new ConsultationRepository(db) : new MemoryDraftStore();
  const { draft, revision } = await store.create({
    profileId: MEERA,
    source: "manual",
    fixtureId: null,
    locale: "en-IN",
    segments: [newSegment(DOCTOR), newSegment("Okay.")],
  });
  const r2 = await store.addRevision(MEERA, draft.id, 1, [editSegment(revision.segments[0], DOCTOR, "doctor"), revision.segments[1]]);
  const { savedAt: _s, ...t } = r2 as StoredRevision;
  void _s;
  return { f, db, t: t as TranscriptRevision, plans: new PlanRepository(db) };
}

function verified(t: TranscriptRevision, form = FORM, quotes = QUOTES, v = ALL) {
  const seg = t.segments[0];
  const ev = Object.fromEntries(
    Object.entries(quotes).flatMap(([k, q]) => {
      if (!q) return [];
      const at = seg.text.indexOf(q);
      return [[k, evidenceFromSelection(seg.text, at, at + q.length, seg.id, t.revision)!]];
    }),
  );
  const p = buildMeasurement("3c8e1a2b-5d4f-4e6a-8b9c-0d1e2f3a4b5c", form, ev);
  if (!p.success) throw p.error;
  return { p: p.data, record: candidateRecord(t, p.data, 1, v) };
}

describe("measurement tasks", () => {
  it("persists one task after confirmation; duplicate confirmation adds nothing; no unit or target is invented", async () => {
    const w = await world(true);
    const { p, record } = verified(w.t);
    expect(measurementBlockers(w.t, p, ALL)).toEqual([]);
    const input = { activeProfileId: MEERA, record, transcript: null };
    const first = await w.plans.applyMeasurement(input);
    expect(first.created).toBe(true);
    expect(await w.plans.applyMeasurement(input)).toEqual({ task: first.task, created: false });
    w.db.close();
    const list = await new PlanRepository(await openDb(w.f)).listMeasurementTasks(MEERA);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ metric: "fasting blood glucose", frequency: "daily", timing: "every morning", status: "active" });
    expect(Object.keys(list[0]).filter((k) => /unit|target/i.test(k))).toEqual([]);
    expect(await new PlanRepository(await openDb(w.f)).listMeasurementTasks(ARJUN)).toEqual([]);
  });

  it("nothing persists before confirmation", async () => {
    const w = await world(true);
    const { p } = verified(w.t);
    const unverified = candidateRecord(w.t, p, 1, null);
    await expect(w.plans.applyMeasurement({ activeProfileId: MEERA, record: unverified, transcript: null })).rejects.toBeInstanceOf(ApplyRejected);
    expect(await w.plans.listMeasurementTasks(MEERA)).toEqual([]);
  });

  it("timing may be missing; it stays unknown", async () => {
    const w = await world(false);
    const { record } = verified(w.t, { ...FORM, timing: "" }, { metric: "fasting blood glucose", frequency: "every morning" });
    const r = await w.plans.applyMeasurement({ activeProfileId: MEERA, record, transcript: w.t });
    expect(r.task.timing).toBeNull();
    expect(r.task.provenance.transcriptRetained).toBe(false);
  });

  const reject = async (w: Awaited<ReturnType<typeof world>>, record: unknown, active = MEERA) => {
    await expect(w.plans.applyMeasurement({ activeProfileId: active, record: record as never, transcript: null })).rejects.toBeInstanceOf(ApplyRejected);
    expect(await w.plans.listMeasurementTasks(MEERA)).toEqual([]);
  };

  it("keeps weekly pending, rejects missing metric, partial checks, wrong profile and unlabeled evidence", async () => {
    const w = await world(true);
    const weekly = verified(w.t, { ...FORM, frequency: "weekly" });
    expect(measurementBlockers(w.t, weekly.p, ALL)[0]).toMatch(/Weekly measurement tasks are not supported/);
    await reject(w, weekly.record);

    const noMetric = verified(w.t, { ...FORM, metric: "" }, { frequency: "every morning", timing: "every morning" });
    expect(measurementBlockers(w.t, noMetric.p, ALL)).toEqual(["What to measure and how often are required."]);
    await reject(w, noMetric.record);

    const partial = { ...ALL, attestedFields: ["metric", "frequency"] };
    const blanket = verified(w.t, FORM, QUOTES, partial);
    expect(measurementBlockers(w.t, blanket.p, partial)).toEqual(["Check every field, including the ones marked Not specified."]);
    await reject(w, blanket.record);

    const { p, record } = verified(w.t);
    await reject(w, record, ARJUN);
    const unlabeled = { ...w.t, segments: [{ ...w.t.segments[0], speaker: "patient" as const }, w.t.segments[1]] };
    expect(measurementBlockers(unlabeled, p, ALL)[0]).toMatch(/Label the paragraphs/);
    await reject(w, { ...record, attribution: "patient" });
  });
});
