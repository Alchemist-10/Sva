import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { DoseRepository, ReportRejected } from "../lib/db/doses";
import { openDb } from "../lib/db/idb";
import type { MedicationPlan } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { todaysOccurrences } from "../lib/plan/occurrences";
import { resolveReport } from "../lib/plan/report";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const TZ = "Asia/Kolkata";
const at = (localDate: string, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(Date.parse(`${localDate}T00:00:00Z`) + (h * 60 + m - 330) * 60_000);
};

const base: MedicationPlan = {
  id: "7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10:v1",
  profileId: MEERA,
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
const twice: MedicationPlan = {
  ...base,
  id: "aaaaaaaa-0b7d-4e57-9a43-3c5f1d2b8e10:v1",
  candidateId: "aaaaaaaa-0b7d-4e57-9a43-3c5f1d2b8e10",
  nameRaw: "Amlodipine",
  frequency: "twice_daily",
  mealTiming: null,
  explicitTimes: ["08:00", "20:00"],
};
const NOON = at("2026-11-30", "12:00");
const occ = (plans: MedicationPlan[], now = NOON) => todaysOccurrences(plans, [], {}, now, TZ);

async function setup(plans: MedicationPlan[]) {
  const f = new IDBFactory();
  const db = await openDb(f);
  await new ProfileRepository(db).seedDemo();
  await new ProfileRepository(db).setActive(MEERA);
  await new Promise<void>((r) => {
    const t = db.transaction("medicationPlans", "readwrite");
    for (const p of plans) t.objectStore("medicationPlans").add(p);
    t.oncomplete = () => r();
  });
  return { f, db, doses: new DoseRepository(db) };
}

const rawReports = (db: IDBDatabase) =>
  new Promise<unknown[]>((r) => (db.transaction("doseReports").objectStore("doseReports").getAll().onsuccess = (e) => r((e.target as IDBRequest<unknown[]>).result)));

describe("resolving a spoken or typed report to one of today's doses", () => {
  const plans = [base, twice];
  const today = occ(plans);

  it("no match: unknown medicine, or a slot that does not exist today", () => {
    expect(resolveReport(today, plans, { medicine: "aspirin" })).toEqual({ kind: "none" });
    expect(resolveReport(today, plans, { medicine: "metformin", slot: "dinner" })).toEqual({ kind: "none" });
    expect(resolveReport([], plans, {})).toEqual({ kind: "none" });
  });

  it("one match: exact source name, case-insensitive, never translated", () => {
    const r = resolveReport(today, plans, { medicine: " METFORMIN " });
    expect(r).toMatchObject({ kind: "one", occurrence: { id: `${base.id}:2026-11-30:after-breakfast` } });
    expect(resolveReport(today, plans, { medicine: "metformina" })).toEqual({ kind: "none" });
  });

  it("multiple matches: twice-daily without a slot, or two plans with the same name", () => {
    const r = resolveReport(today, plans, { medicine: "amlodipine" });
    expect(r.kind).toBe("many");
    expect(r.kind === "many" && r.options.map((o) => o.slot)).toEqual(["08:00", "20:00"]);
    const other = { ...base, id: "bbbbbbbb-0b7d-4e57-9a43-3c5f1d2b8e10:v1", mealTiming: { relation: "after" as const, meal: "dinner" as const } };
    const same = resolveReport(occ([base, other]), [base, other], { medicine: "metformin" });
    expect(same.kind === "many" && same.options.map((o) => o.planId)).toEqual([base.id, other.id]);
    expect(resolveReport(today, plans, {}).kind).toBe("many");
  });

  it("a slot hint disambiguates: prescribed time or the meal it is relative to", () => {
    expect(resolveReport(today, plans, { medicine: "amlodipine", slot: "20:00" })).toMatchObject({ kind: "one", occurrence: { slot: "20:00" } });
    expect(resolveReport(today, plans, { slot: "breakfast" })).toMatchObject({ kind: "one", occurrence: { planId: base.id } });
    expect(resolveReport(today, plans, { slot: "after-breakfast" })).toMatchObject({ kind: "one", occurrence: { planId: base.id } });
    // No guessed mapping from words like "morning".
    expect(resolveReport(today, plans, { medicine: "amlodipine", slot: "morning" })).toEqual({ kind: "none" });
  });

  it("ignores occurrences whose plan is not given", () => {
    expect(resolveReport(today, [base], { medicine: "amlodipine" })).toEqual({ kind: "none" });
  });
});

describe("DoseRepository.report", () => {
  const id = `${twice.id}:2026-11-30:08:00`;

  it("writes one self-reported event that shows as taken after a reload", async () => {
    const { f, db, doses } = await setup([twice]);
    const r = await doses.report({ activeProfileId: MEERA, occurrenceId: id, status: "taken", now: NOON });
    expect(r).toEqual({ report: { id, profileId: MEERA, status: "taken" }, created: true });
    expect(await rawReports(db)).toMatchObject([
      { createdAt: NOON.toISOString(), updatedAt: NOON.toISOString(), rev: 1, id, profileId: MEERA, planId: twice.id, date: "2026-11-30", slot: "08:00", status: "taken", loggedAt: NOON.toISOString(), selfReported: true, source: "manual" },
    ]);
    db.close();
    const db2 = await openDb(f);
    const after = todaysOccurrences([twice], await new DoseRepository(db2).reports(MEERA), {}, NOON, TZ);
    expect(after.map((o) => [o.slot, o.state])).toEqual([["08:00", "taken"], ["20:00", "upcoming"]]);
    expect(await new DoseRepository(db2).reports(ARJUN)).toEqual([]);
  });

  it("replay writes nothing and returns the stored report, even with a different status", async () => {
    const { db, doses } = await setup([twice]);
    await doses.report({ activeProfileId: MEERA, occurrenceId: id, status: "taken", now: NOON });
    const before = await rawReports(db);
    const again = await doses.report({ activeProfileId: MEERA, occurrenceId: id, status: "skipped", now: at("2026-11-30", "13:00") });
    expect(again).toEqual({ report: { id, profileId: MEERA, status: "taken" }, created: false });
    expect(await rawReports(db)).toEqual(before);
  });

  it("cancellation: without a report call nothing is written", async () => {
    const { db, doses } = await setup([twice]);
    expect(resolveReport(occ([twice]), [twice], { medicine: "amlodipine", slot: "08:00" }).kind).toBe("one");
    expect(await rawReports(db)).toEqual([]);
    expect(await doses.reports(MEERA)).toEqual([]);
  });

  it("rejects a stale action: yesterday's dose after midnight in the profile time zone", async () => {
    const { db, doses } = await setup([twice]);
    // 18:30 UTC on 30 Nov is already 1 Dec in Kolkata.
    const next = new Date("2026-11-30T18:30:00Z");
    await expect(doses.report({ activeProfileId: MEERA, occurrenceId: id, status: "taken", now: next })).rejects.toBeInstanceOf(ReportRejected);
    await expect(
      doses.report({ activeProfileId: MEERA, occurrenceId: `${twice.id}:2026-12-01:08:00`, status: "taken", now: NOON }),
    ).rejects.toThrow("dose is not in today's schedule");
    expect(await rawReports(db)).toEqual([]);
  });

  it("rejects a superseded plan, another profile and unknown occurrences", async () => {
    const old = { ...twice, status: "superseded" as const };
    const v2 = { ...twice, id: twice.id.replace(":v1", ":v2"), candidateVersion: 2 };
    const { db, doses } = await setup([old, v2]);
    const report = (occurrenceId: string, activeProfileId = MEERA) => doses.report({ activeProfileId, occurrenceId, status: "taken", now: NOON });
    await expect(report(id)).rejects.toThrow("plan is no longer active");
    await expect(report(`${v2.id}:2026-11-30:08:00`, ARJUN)).rejects.toThrow("dose belongs to another profile");
    await expect(report(`${v2.id}:2026-11-30:09:00`)).rejects.toThrow("dose is not in today's schedule");
    await expect(report("nope")).rejects.toThrow("unknown dose");
    await expect(report("cccccccc-0b7d-4e57-9a43-3c5f1d2b8e10:v1:2026-11-30:08:00")).rejects.toThrow("unknown dose");
    expect(await rawReports(db)).toEqual([]);
    expect((await report(`${v2.id}:2026-11-30:08:00`)).created).toBe(true);
  });
});
