import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { openDb, request, transact } from "../lib/db/idb";
import { type MedicationPlan, PlanRepository } from "../lib/db/plans";
import { buildAdherence } from "../lib/plan/adherence";

// Frozen clock: 30 Nov 2026 10:00 in Kolkata (UTC+5:30), so "today" is 30 Nov.
const NOW = new Date("2026-11-30T04:30:00Z");
const TZ = "Asia/Kolkata";
const MEERA = "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c01";
const CANDIDATE = "7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10";

const base: MedicationPlan = {
  id: `${CANDIDATE}:v1`,
  profileId: MEERA,
  candidateId: CANDIDATE,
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
  verification: { method: "prescription_checked", verifiedAt: "2026-11-25T04:00:00Z", attestedFields: [] },
  provenance: { transcriptRetained: true, quotes: [] },
  createdAt: "2026-11-25T04:00:00Z",
};

// Version 2 replaces version 1 on 28 Nov (Kolkata), at the same instant it is created.
const v1 = { ...base, status: "superseded" as const, supersededAt: "2026-11-28T04:00:00Z", supersededBy: `${CANDIDATE}:v2` };
const v2 = { ...base, id: `${CANDIDATE}:v2`, candidateVersion: 2, createdAt: "2026-11-28T04:00:00Z", mealTiming: null, explicitTimes: ["08:00"] };

const rows = (plans: MedicationPlan[], reports: { id: string; profileId: string; status: "taken" | "skipped" }[] = []) =>
  buildAdherence({ plans, reports, now: NOW, timeZone: TZ });
const cellsByDate = (plans: MedicationPlan[], reports: Parameters<typeof rows>[1] = []) =>
  Object.fromEntries(rows(plans, reports)[0].cells.map((c) => [c.date, c.slots]));

describe("buildAdherence", () => {
  it("returns 14 days ending today, oldest first", () => {
    const [row] = rows([base]);
    expect(row.cells).toHaveLength(14);
    expect(row.cells[0].date).toBe("2026-11-17");
    expect(row.cells[13].date).toBe("2026-11-30");
  });

  it("leaves days before the plan existed blank, not not-reported", () => {
    const cells = cellsByDate([base]);
    expect(cells["2026-11-24"]).toEqual([]);
    expect(cells["2026-11-25"]).toEqual([{ slot: "after-breakfast", state: "not_reported" }]);
  });

  it("shows taken and skipped only where a report exists, everything else not reported", () => {
    const reports = [
      { id: `${CANDIDATE}:v1:2026-11-26:after-breakfast`, profileId: MEERA, status: "taken" as const },
      { id: `${CANDIDATE}:v1:2026-11-27:after-breakfast`, profileId: MEERA, status: "skipped" as const },
    ];
    const cells = cellsByDate([base], reports);
    expect(cells["2026-11-26"]).toEqual([{ slot: "after-breakfast", state: "taken" }]);
    expect(cells["2026-11-27"]).toEqual([{ slot: "after-breakfast", state: "skipped" }]);
    expect(cells["2026-11-29"]).toEqual([{ slot: "after-breakfast", state: "not_reported" }]);
  });

  it("ignores reports from other profiles", () => {
    const reports = [{ id: `${CANDIDATE}:v1:2026-11-26:after-breakfast`, profileId: "00000000-0000-4000-8000-000000000000", status: "taken" as const }];
    expect(cellsByDate([base], reports)["2026-11-26"]).toEqual([{ slot: "after-breakfast", state: "not_reported" }]);
  });

  it("shows the version boundary and keeps reports made under the earlier version", () => {
    const reports = [
      { id: `${CANDIDATE}:v1:2026-11-26:after-breakfast`, profileId: MEERA, status: "taken" as const },
      { id: `${CANDIDATE}:v1:2026-11-28:after-breakfast`, profileId: MEERA, status: "skipped" as const },
    ];
    const [row] = rows([v1, v2], reports);
    expect(row.boundaries).toEqual([{ date: "2026-11-28", fromVersion: 1, toVersion: 2 }]);
    expect(row.cells.find((c) => c.date === "2026-11-26")?.slots).toEqual([{ slot: "after-breakfast", state: "taken" }]);
    // On the 28th the correction replaces v1 that day, so v1's slot still shows its report; the 08:00 slot of v2 is not reported.
    expect(row.cells.find((c) => c.date === "2026-11-28")?.slots).toEqual([
      { slot: "after-breakfast", state: "skipped" },
      { slot: "08:00", state: "not_reported" },
    ]);
    expect(row.cells.find((c) => c.date === "2026-11-27")?.slots).toEqual([{ slot: "after-breakfast", state: "not_reported" }]);
  });

  it("keeps a dose reported under a version corrected the same day", () => {
    // v1 (08:00) is replaced on 28 Nov by v3 (09:00); the 08:00 dose taken that day still counts.
    const early = { ...base, explicitTimes: ["08:00"], mealTiming: null, status: "superseded" as const, supersededAt: "2026-11-28T04:00:00Z", supersededBy: `${CANDIDATE}:v2` };
    const corrected = { ...base, id: `${CANDIDATE}:v2`, candidateVersion: 2, createdAt: "2026-11-28T04:00:00Z", mealTiming: null, explicitTimes: ["09:00"] };
    const reports = [{ id: `${CANDIDATE}:v1:2026-11-28:08:00`, profileId: MEERA, status: "taken" as const }];
    expect(cellsByDate([early, corrected], reports)["2026-11-28"]).toEqual([
      { slot: "08:00", state: "taken" },
      { slot: "09:00", state: "not_reported" },
    ]);
  });

  it("shows weekly plans only on their weekday", () => {
    const weekly = { ...base, frequency: "weekly" as const, weekday: "mon" as const, createdAt: "2026-11-01T04:00:00Z" };
    const cells = rows([weekly])[0].cells;
    // 23 and 30 Nov 2026 are Mondays.
    expect(cells.filter((c) => c.slots.length > 0).map((c) => c.date)).toEqual(["2026-11-23", "2026-11-30"]);
  });
});

describe("PlanRepository.listVersions", () => {
  it("returns superseded versions too, unlike listActive", async () => {
    const db = await openDb(new IDBFactory());
    await transact(db, ["medicationPlans"], "readwrite", (t) =>
      Promise.all([request(t.objectStore("medicationPlans").put(v1)), request(t.objectStore("medicationPlans").put(v2))]),
    );
    const plans = new PlanRepository(db);
    expect((await plans.listVersions(MEERA)).map((p) => p.id)).toEqual([v1.id, v2.id]);
    expect((await plans.listActive(MEERA)).map((p) => p.id)).toEqual([v2.id]);
  });
});
