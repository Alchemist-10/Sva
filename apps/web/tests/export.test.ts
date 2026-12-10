import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { ConsultationRepository } from "../lib/db/consultations";
import { buildExport, EXPORT_STORES, exportFileName } from "../lib/db/export";
import { openDb } from "../lib/db/idb";
import type { FollowUp, MeasurementTask, MedicationPlan } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { MemoryDraftStore } from "../lib/consultation/memoryStore";
import { segmentsFromText } from "../lib/consultation/segments";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const NOW = new Date("2026-11-30T20:00:00Z");

const segs = (t: string) => {
  const r = segmentsFromText(t);
  if (!r.ok) throw new Error(r.error);
  return r.segments;
};
const input = (profileId: string, text: string) => ({ profileId, source: "manual" as const, fixtureId: null, locale: "en-IN" as const, segments: segs(text) });

const verification = { method: "prescription_checked" as const, verifiedAt: "2026-11-30T04:00:00Z", attestedFields: ["name", "dose", "frequency"] };
const quote = (field: string, q: string) => ({ field, quote: q, segmentId: "11111111-2222-4333-8444-555555555555", startChar: 0, endChar: q.length });

const plan = (profileId: string, consultationId: string, n: string): MedicationPlan => ({
  id: `7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e1${n}:v1`,
  profileId,
  candidateId: `7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e1${n}`,
  candidateVersion: 1,
  consultationId,
  transcriptRevision: 1,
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
  verification,
  provenance: { transcriptRetained: true, quotes: [quote("name", "metformin")] },
  createdAt: "2026-11-30T04:00:00Z",
});

const followUp = (profileId: string, consultationId: string, n: string): FollowUp => ({
  id: `8a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e1${n}:v1`,
  profileId,
  candidateId: `8a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e1${n}`,
  candidateVersion: 1,
  consultationId,
  transcriptRevision: 1,
  localDate: "2026-12-14",
  localTime: null,
  facility: null,
  status: "reminder",
  resolvedFrom: { consultationDate: "2026-11-30", amount: 2, unit: "weeks" },
  verification,
  provenance: { transcriptRetained: true, quotes: [quote("date", "two weeks")] },
  createdAt: "2026-11-30T04:00:00Z",
});

const task = (profileId: string, consultationId: string, n: string): MeasurementTask => ({
  id: `9a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e1${n}:v1`,
  profileId,
  candidateId: `9a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e1${n}`,
  candidateVersion: 1,
  consultationId,
  transcriptRevision: 1,
  metric: "blood sugar",
  frequency: "daily",
  timing: "before breakfast",
  status: "active",
  verification,
  provenance: { transcriptRetained: true, quotes: [quote("metric", "blood sugar")] },
  createdAt: "2026-11-30T04:00:00Z",
});

const put = (db: IDBDatabase, store: string, row: unknown) =>
  new Promise<void>((resolve, reject) => {
    const t = db.transaction(store, "readwrite");
    t.objectStore(store).put(row);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });

async function seed() {
  const db = await openDb(new IDBFactory());
  const profiles = new ProfileRepository(db);
  await profiles.seedDemo();
  const repo = new ConsultationRepository(db);
  const memory = new MemoryDraftStore();
  const out = { meera: "", arjun: "" };
  for (const [who, id] of [["meera", MEERA], ["arjun", ARJUN]] as const) {
    // Retained writes check the active profile (#71).
    await profiles.setActive(id);
    const { draft, revision } = await repo.create(input(id, `${who} kept transcript.\n\nOkay.`));
    await repo.addRevision(id, draft.id, 1, revision.segments);
    out[who] = draft.id;
    const n = who === "meera" ? "1" : "2";
    await put(db, "medicationPlans", plan(id, draft.id, n));
    await put(db, "followUps", followUp(id, draft.id, n));
    await put(db, "measurementTasks", task(id, draft.id, n));
    await put(db, "candidates", { profileId: id, consultationId: draft.id, version: 1, state: "applied", proposal: { id: `c-${who}` } });
    await put(db, "doseReports", { id: `${plan(id, draft.id, n).id}:2026-11-30:after-breakfast`, profileId: id, status: "taken" });
    await put(db, "reminderPrefs", { key: `${plan(id, draft.id, n).id}:after-breakfast`, profileId: id, planId: plan(id, draft.id, n).id, slot: "after-breakfast", time: "09:30" });
  }
  // Invalid rows for Meera are skipped, not repaired.
  await put(db, "medicationPlans", { ...plan(MEERA, out.meera, "3"), dose: null });
  const session = await memory.create(input(MEERA, "SESSION ONLY secret words.\n\nOkay."));
  await profiles.setActive(null);
  return { db, meera: out.meera, arjun: out.arjun, sessionDraft: session.draft.id };
}

const keysDeep = (v: unknown, acc: string[] = []): string[] => {
  if (Array.isArray(v)) v.forEach((x) => keysDeep(x, acc));
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      acc.push(k);
      keysDeep(x, acc);
    }
  return acc;
};
const binary = (v: unknown): boolean =>
  v instanceof Blob || v instanceof ArrayBuffer || ArrayBuffer.isView(v) || (!!v && typeof v === "object" && Object.values(v).some(binary));

describe("profile export", () => {
  it("contains only the chosen profile's retained rows", async () => {
    const { db, meera, arjun } = await seed();
    const e = await buildExport(db, MEERA, NOW);
    expect(e).toMatchObject({ format: "sva-profile-export", version: 1, synthetic: true, notice: "Fictional demo data. Not medical records." });
    expect(e.profile.id).toBe(MEERA);
    for (const { store } of EXPORT_STORES)
      for (const row of e.records[store]) expect((row as { profileId: string }).profileId, store).toBe(MEERA);
    for (const store of ["transcriptRevisions", "consents", "medicationPlans", "followUps", "measurementTasks"] as const)
      for (const row of e.records[store]) expect((row as { consultationId: string }).consultationId).toBe(meera);
    expect(JSON.stringify(e)).not.toContain(arjun);
    expect(JSON.stringify(e)).not.toContain(ARJUN);
    expect(e.counts).toEqual({
      consultations: 1,
      transcriptRevisions: 2,
      consents: 1,
      candidates: 1,
      medicationPlans: 1,
      followUps: 1,
      measurementTasks: 1,
      doseReports: 1,
      reminderPrefs: 1,
      snoozes: 0,
      observations: 0,
      symptoms: 0,
      sharing: 0,
    });
    for (const { store } of EXPORT_STORES) expect(e.counts[store]).toBe(e.records[store].length);
  });

  it("keeps verification and provenance unchanged", async () => {
    const { db, meera } = await seed();
    const e = await buildExport(db, MEERA, NOW);
    expect(e.records.medicationPlans).toEqual([plan(MEERA, meera, "1")]);
    expect(e.records.followUps).toEqual([followUp(MEERA, meera, "1")]);
    expect(e.records.measurementTasks).toEqual([task(MEERA, meera, "1")]);
    expect((e.records.medicationPlans[0] as MedicationPlan).verification).toEqual(verification);
  });

  it("excludes session-only drafts, audio and binary values", async () => {
    const { db, sessionDraft } = await seed();
    const e = await buildExport(db, MEERA, NOW);
    const text = JSON.stringify(e);
    expect(text).not.toContain(sessionDraft);
    expect(text).not.toContain("SESSION ONLY");
    expect(keysDeep(e).filter((k) => /audio|blob|wav|recording/i.test(k))).toEqual([]);
    expect(binary(e)).toBe(false);
  });

  it("is JSON that round-trips and uses the injected clock", async () => {
    const { db } = await seed();
    const e = await buildExport(db, MEERA, NOW);
    expect(JSON.parse(JSON.stringify(e))).toEqual(e);
    expect(e.generatedAt).toBe("2026-11-30T20:00:00.000Z");
    // 20:00 UTC is 1 Dec 01:30 in Kolkata: the file name uses the profile's date.
    expect(exportFileName(e.profile, NOW)).toBe("sva-Meera-2026-12-01.json");
  });

  it("rejects an unknown profile", async () => {
    const { db } = await seed();
    await expect(buildExport(db, "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c77", NOW)).rejects.toThrow("Profile not found");
  });
});
