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
import {
  blockers,
  buildProposal,
  candidateRecord,
  EMPTY_FORM,
  evidenceFromSelection,
  type MedField,
  MED_FIELDS,
  type MedForm,
  type Verification,
} from "../lib/plan/medication";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const DOCTOR = "Continue metformin 500 milligram tablets. Take one tablet after breakfast every day.";
const FORM: MedForm = { ...EMPTY_FORM, name: "metformin", strengthValue: "500", doseValue: "1", frequency: "daily", mealRelation: "after", meal: "breakfast" };
const QUOTES: Partial<Record<MedField, string>> = {
  name: "metformin",
  strength: "500 milligram",
  dose: "one tablet",
  frequency: "every day",
  mealTiming: "after breakfast",
};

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
  const labeled = [editSegment(revision.segments[0], DOCTOR, "doctor"), revision.segments[1]];
  const r2 = await store.addRevision(MEERA, draft.id, 1, labeled);
  const { savedAt: _s, ...t } = r2 as StoredRevision;
  void _s;
  return { f, db, store, draft, t: t as TranscriptRevision, plans: new PlanRepository(db) };
}

function evidenceFor(t: TranscriptRevision, quotes = QUOTES) {
  const seg = t.segments[0];
  return Object.fromEntries(
    Object.entries(quotes).flatMap(([k, q]) => {
      if (!q) return [];
      const at = seg.text.indexOf(q);
      return [[k, evidenceFromSelection(seg.text, at, at + q.length, seg.id, t.revision)!]];
    }),
  );
}

const ALL: Verification = { method: "prescription_checked", verifiedAt: "2026-11-30T10:00:00Z", attestedFields: [...MED_FIELDS] };

function verified(t: TranscriptRevision, form = FORM, quotes = QUOTES, v = ALL) {
  const p = buildProposal("7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10", form, evidenceFor(t, quotes));
  if (!p.success) throw p.error;
  return { p: p.data, record: candidateRecord(t, p.data, 1, v) };
}

describe("verified medication plans", () => {
  it("retained scenario: applies once, survives reload, keeps quotes and the transcript link", async () => {
    const w = await world(true);
    const { p, record } = verified(w.t);
    expect(blockers(w.t, p, ALL)).toEqual([]);
    const first = await w.plans.applyMedication({ activeProfileId: MEERA, record, transcript: null });
    expect(first.created).toBe(true);
    const again = await w.plans.applyMedication({ activeProfileId: MEERA, record, transcript: null });
    expect(again).toEqual({ plan: first.plan, created: false });
    w.db.close();

    const plans = new PlanRepository(await openDb(w.f));
    const list = await plans.listActive(MEERA);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      nameRaw: "metformin",
      dose: { value: 1, unit: "tablet" },
      frequency: "daily",
      mealTiming: { relation: "after", meal: "breakfast" },
      transcriptRevision: 2,
      provenance: { transcriptRetained: true },
    });
    expect(list[0].provenance.quotes.map((q) => q.quote)).toEqual(["metformin", "500 milligram", "one tablet", "every day", "after breakfast"]);
    expect(await plans.listActive(ARJUN)).toEqual([]);
  });

  it("discarding a retained draft keeps the plan and its quotes", async () => {
    const w = await world(true);
    await w.plans.applyMedication({ activeProfileId: MEERA, record: verified(w.t).record, transcript: null });
    await w.store.discard(MEERA, w.draft.id);
    expect((await w.plans.listActive(MEERA))[0].provenance.quotes).toHaveLength(5);
  });

  it("declined scenario: plan keeps only quotes; no transcript is written", async () => {
    const w = await world(false);
    const res = await w.plans.applyMedication({ activeProfileId: MEERA, record: verified(w.t).record, transcript: w.t });
    expect(res.plan.provenance.transcriptRetained).toBe(false);
    w.db.close();
    const db = await openDb(w.f);
    const count = (s: string) => new Promise<number>((r) => (db.transaction(s).objectStore(s).count().onsuccess = (e) => r((e.target as IDBRequest<number>).result)));
    expect([await count("consultations"), await count("transcriptRevisions"), await count("medicationPlans")]).toEqual([0, 0, 1]);
  });

  const reject = async (w: Awaited<ReturnType<typeof world>>, record: unknown, active = MEERA) => {
    await expect(
      w.plans.applyMedication({ activeProfileId: active, record: record as never, transcript: w.store.retained ? null : w.t }),
    ).rejects.toBeInstanceOf(ApplyRejected);
    expect(await w.plans.listActive(MEERA)).toEqual([]);
  };

  it("rejects blanket confirmation", async () => {
    const w = await world(true);
    const v = { ...ALL, attestedFields: ["name", "dose", "frequency"] };
    const { p, record } = verified(w.t, FORM, QUOTES, v);
    expect(blockers(w.t, p, v)).toEqual(["Check every field, including the ones marked Not specified."]);
    await reject(w, record);
  });

  it("rejects wrong-profile references", async () => {
    const w = await world(true);
    const { record } = verified(w.t);
    await reject(w, record, ARJUN);
    await reject(w, { ...record, profileId: ARJUN }, ARJUN);
  });

  it("rejects unsupported schedules", async () => {
    const w = await world(true);
    const twice = verified(w.t, { ...FORM, frequency: "twice_daily" });
    expect(blockers(w.t, twice.p, ALL)).toEqual(["Twice daily needs the two clock times from the prescription."]);
    await reject(w, twice.record);
    const flagged = verified(w.t);
    await reject(w, { ...flagged.record, proposal: { ...flagged.p, uncertainty: ["UNSUPPORTED_SCHEDULE"] } });
    const weekly = verified(w.t, { ...FORM, frequency: "weekly" });
    await reject(w, weekly.record);
  });

  it("rejects missing critical fields and fields without evidence", async () => {
    const w = await world(true);
    const noDose = verified(w.t, { ...FORM, doseValue: "" }, { ...QUOTES, dose: undefined });
    await reject(w, noDose.record);
    const { dose: _d, ...rest } = QUOTES;
    void _d;
    const p = buildProposal("7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10", FORM, evidenceFor(w.t, rest));
    expect(p.success && blockers(w.t, p.data, ALL)).toEqual(["Dose: select the words in the transcript that say this."]);
  });

  it("rejects evidence that is not labeled as the doctor, stale or tampered", async () => {
    const w = await world(true);
    const { p, record } = verified(w.t);
    const unlabeled = { ...w.t, segments: [{ ...w.t.segments[0], speaker: "unknown" as const, attributionSource: "none" as const }, w.t.segments[1]] };
    expect(candidateRecord(unlabeled, p, 1, ALL).attribution).toBe("unknown");
    await reject(w, { ...record, attribution: "unknown", attributionSource: "none" });

    const tampered = { ...p, name: { ...p.name, value: "insulin", evidence: { ...p.name.evidence!, quote: "metforminX".slice(0, 9).replace("m", "M") } } };
    await reject(w, { ...record, proposal: tampered });

    await w.store.addRevision(MEERA, w.draft.id, 2, w.t.segments.map((s) => editSegment(s, s.text + " ", s.speaker)));
    await reject(w, record);
  });
});

describe("evidenceFromSelection", () => {
  it("uses code-point offsets and trims whitespace", () => {
    const text = "മെറ്റ്ഫോർമിൻ 500 മില്ലിഗ്രാം";
    const at = text.indexOf("500");
    const e = evidenceFromSelection(text, at - 1, at + 4, "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c01", 1)!;
    expect(e.quote).toBe("500");
    expect(e.startChar).toBe(Array.from(text.slice(0, at)).length);
    expect(e.endChar - e.startChar).toBe(3);
    expect(evidenceFromSelection(text, 3, 3, "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c01", 1)).toBeNull();
  });
});

describe("rebaseEvidence", () => {
  it("keeps evidence when the paragraph text is unchanged and drops it when edited", async () => {
    const { rebaseEvidence } = await import("../lib/plan/medication");
    const w = await world(true);
    const ev = evidenceFor(w.t);
    const sameText = { ...w.t, revision: 3 };
    expect(Object.values(rebaseEvidence(ev, sameText)).every((e) => e!.revision === 3)).toBe(true);
    const edited = { ...w.t, revision: 3, segments: [{ ...w.t.segments[0], text: "Stop metformin." }, w.t.segments[1]] };
    expect(Object.keys(rebaseEvidence(ev, edited))).toEqual([]);
  });
});
