import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { DoseRepository } from "../lib/db/doses";
import { openDb } from "../lib/db/idb";
import type { MedicationPlan } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { todaysOccurrences } from "../lib/plan/occurrences";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const TZ = "Asia/Kolkata";
// 30 Nov 2026 (a Monday) in Kolkata = UTC+5:30.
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
const twice: MedicationPlan = { ...base, id: "aaaaaaaa-0b7d-4e57-9a43-3c5f1d2b8e10:v1", frequency: "twice_daily", mealTiming: null, explicitTimes: ["08:00", "20:00"] };
const states = (o: { slot: string; state: string }[]) => Object.fromEntries(o.map((x) => [x.slot, x.state]));

describe("today's dose occurrences (frozen clock)", () => {
  it("meal-relative doses use a per-meal reminder default, labeled as a reminder, never a medical time", () => {
    const meal = (m: "breakfast" | "lunch" | "dinner" | "food") =>
      todaysOccurrences([{ ...base, mealTiming: { relation: "after", meal: m } }], [], {}, at("2026-11-30", "09:00"), TZ)[0].reminderTime;
    expect([meal("breakfast"), meal("lunch"), meal("dinner"), meal("food")]).toEqual(["09:30", "13:30", "20:30", "09:30"]);
    const [o] = todaysOccurrences([base], [], {}, at("2026-11-30", "09:00"), TZ);
    expect(o).toMatchObject({ slot: "after-breakfast", medicalTime: null, reminderTime: "09:30", reminderChosen: false, state: "upcoming" });
    expect(o.id).toBe("7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10:v1:2026-11-30:after-breakfast");
    const chosen = todaysOccurrences([base], [], { [`${base.id}:after-breakfast`]: "08:15" }, at("2026-11-30", "09:00"), TZ)[0];
    expect(chosen).toMatchObject({ reminderTime: "08:15", reminderChosen: true, state: "due", medicalTime: null });
  });

  it("is due for two hours after the time, then not reported", () => {
    const s = (hhmm: string) => states(todaysOccurrences([twice], [], {}, at("2026-11-30", hhmm), TZ));
    expect(s("07:59")).toEqual({ "08:00": "upcoming", "20:00": "upcoming" });
    expect(s("08:00")).toEqual({ "08:00": "due", "20:00": "upcoming" });
    expect(s("09:59")).toEqual({ "08:00": "due", "20:00": "upcoming" });
    expect(s("10:00")).toEqual({ "08:00": "not_reported", "20:00": "upcoming" });
    expect(s("23:59")).toEqual({ "08:00": "not_reported", "20:00": "not_reported" });
  });

  it("starts a new day at midnight in the profile time zone, not UTC", () => {
    // 18:29 UTC is 23:59 on 30 Nov in Kolkata; 18:30 UTC is 00:00 on 1 Dec.
    const before = todaysOccurrences([twice], [], {}, new Date("2026-11-30T18:29:00Z"), TZ);
    const after = todaysOccurrences([twice], [], {}, new Date("2026-11-30T18:30:00Z"), TZ);
    expect(before.map((o) => [o.date, o.state])).toEqual([["2026-11-30", "not_reported"], ["2026-11-30", "not_reported"]]);
    expect(after.map((o) => [o.date, o.state])).toEqual([["2026-12-01", "upcoming"], ["2026-12-01", "upcoming"]]);
    // Same instant in New York is still 30 Nov afternoon.
    expect(todaysOccurrences([twice], [], {}, new Date("2026-11-30T18:30:00Z"), "America/New_York")[0].date).toBe("2026-11-30");
  });

  it("weekly plans recur only on their weekday", () => {
    const weekly = { ...base, frequency: "weekly" as const, weekday: "mon" as const };
    const days = ["2026-11-30", "2026-12-01", "2026-12-06", "2026-12-07", "2026-12-14"].map(
      (d) => todaysOccurrences([weekly], [], {}, at(d, "12:00"), TZ).length,
    );
    expect(days).toEqual([1, 0, 0, 1, 1]);
  });

  it("does not start before the plan's start date (or its local creation day)", () => {
    const later = { ...base, startDate: "2026-12-02" };
    expect(todaysOccurrences([later], [], {}, at("2026-12-01", "12:00"), TZ)).toEqual([]);
    expect(todaysOccurrences([later], [], {}, at("2026-12-02", "12:00"), TZ)).toHaveLength(1);
    // Created 20:00 UTC on 30 Nov = 1 Dec in Kolkata: nothing due on 30 Nov.
    const late = { ...base, createdAt: "2026-11-30T20:00:00Z" };
    expect(todaysOccurrences([late], [], {}, at("2026-11-30", "23:00"), TZ)).toEqual([]);
  });

  it("supersession: only the active version produces occurrences, so none overlap", () => {
    const old = { ...base, status: "superseded" as const };
    const v2 = { ...base, id: base.id.replace(":v1", ":v2"), candidateVersion: 2, mealTiming: { relation: "after" as const, meal: "dinner" as const } };
    const occ = todaysOccurrences([old, v2], [], {}, at("2026-11-30", "12:00"), TZ);
    expect(occ.map((o) => o.id)).toEqual([`${v2.id}:2026-11-30:after-dinner`]);
  });

  it("reported doses show their report; ids are stable across reload", async () => {
    const f = new IDBFactory();
    const db = await openDb(f);
    await new ProfileRepository(db).seedDemo();
    await new Promise<void>((r) => {
      const t = db.transaction(["medicationPlans", "doseReports"], "readwrite");
      t.objectStore("medicationPlans").add(twice);
      t.objectStore("doseReports").add({ id: `${twice.id}:2026-11-30:08:00`, profileId: MEERA, status: "taken" });
      t.oncomplete = () => r();
    });
    const now = at("2026-11-30", "21:00");
    const first = todaysOccurrences([twice], await new DoseRepository(db).reports(MEERA), {}, now, TZ);
    db.close();
    const db2 = await openDb(f);
    const again = todaysOccurrences([twice], await new DoseRepository(db2).reports(MEERA), {}, now, TZ);
    expect(again).toEqual(first);
    expect(states(first)).toEqual({ "08:00": "taken", "20:00": "due" });
  });

  it("reminder preferences are per profile and never change the plan", async () => {
    const db = await openDb(new IDBFactory());
    await new ProfileRepository(db).seedDemo();
    await new ProfileRepository(db).setActive(MEERA);
    await new Promise<void>((r) => {
      const t = db.transaction("medicationPlans", "readwrite");
      t.objectStore("medicationPlans").add(base);
      t.oncomplete = () => r();
    });
    const doses = new DoseRepository(db);
    await doses.setReminder(MEERA, base.id, "after-breakfast", "08:45");
    await expect(doses.setReminder(ARJUN, base.id, "after-breakfast", "07:00")).rejects.toThrow();
    await expect(doses.setReminder(MEERA, base.id, "after-breakfast", "8.45")).rejects.toThrow();
    expect(await doses.reminderPrefs(MEERA)).toEqual({ [`${base.id}:after-breakfast`]: "08:45" });
    expect(await doses.reminderPrefs(ARJUN)).toEqual({});
    const plan = await new Promise((r) => (db.transaction("medicationPlans").objectStore("medicationPlans").get(base.id).onsuccess = (e) => r((e.target as IDBRequest).result)));
    expect(plan).toEqual(base);
  });
});
