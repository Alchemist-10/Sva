import { describe, expect, it } from "vitest";
import type { Observation } from "../lib/db/observations";
import type { MedicationPlan } from "../lib/db/plans";
import type { StoredSymptom } from "../lib/db/symptoms";
import { nextDose, sinceYesterday, todayState } from "../lib/plan/today";
import { todaysOccurrences, type DoseReport, type DoseSnooze } from "../lib/plan/occurrences";

// Frozen clock: 30 Nov 2026 10:00 in Kolkata (UTC+5:30), a Monday.
const NOW = new Date("2026-11-30T04:30:00Z");
const TZ = "Asia/Kolkata";
const PROFILE = "profile-meera";

const plan = (id: string, over: Partial<MedicationPlan> = {}) =>
  ({
    id,
    candidateId: `cand-${id}`,
    profileId: PROFILE,
    status: "active",
    startDate: "2026-11-01",
    createdAt: "2026-11-01T04:00:00Z",
    frequency: "daily",
    weekday: null,
    mealTiming: null,
    explicitTimes: ["09:00"],
    ...over,
  }) as unknown as MedicationPlan;

const occurrences = (plans: MedicationPlan[], reports: DoseReport[] = [], snoozes: DoseSnooze[] = []) =>
  todaysOccurrences(plans, reports, {}, NOW, TZ, snoozes);

const observation = (recordedAt: string) => ({ id: recordedAt, profileId: PROFILE, recordedAt }) as unknown as Observation;
const symptom = (recordedAt: string) => ({ id: recordedAt, profileId: PROFILE, recordedAt }) as unknown as StoredSymptom;

const noRecords = { now: NOW, timeZone: TZ, observations: [], symptoms: [] };

describe("nextDose", () => {
  it("returns null when there are no plans", () => {
    expect(nextDose(occurrences([]))).toBeNull();
    expect(todayState({ activePlans: 0, occurrences: [] })).toBe("no_plan");
  });

  it("returns null with a plan that has no occurrence today (weekly plan on another day)", () => {
    const weekly = plan("weekly", { frequency: "weekly", weekday: "tue", explicitTimes: ["09:00"] });
    expect(nextDose(occurrences([weekly]))).toBeNull();
    expect(todayState({ activePlans: 1, occurrences: occurrences([weekly]) })).toBe("no_doses_today");
  });

  it("returns null when every dose is reported", () => {
    const p = plan("a");
    const reports = [{ id: `a:2026-11-30:09:00`, profileId: PROFILE, status: "taken" as const }];
    const occ = occurrences([p], reports);
    expect(nextDose(occ)).toBeNull();
    expect(todayState({ activePlans: 1, occurrences: occ })).toBe("all_reported");
  });

  it("picks the due dose over an upcoming one", () => {
    const occ = occurrences([plan("due", { explicitTimes: ["09:00"] }), plan("later", { explicitTimes: ["18:00"] })]);
    expect(nextDose(occ)?.id).toBe("due:2026-11-30:09:00");
    expect(todayState({ activePlans: 2, occurrences: occ })).toBe("doses_pending");
  });

  it("returns a snoozed dose when it is the only open one", () => {
    const occ = occurrences(
      [plan("s", { explicitTimes: ["09:00"] }), plan("u", { explicitTimes: ["18:00"] })],
      [],
      [{ id: "s:2026-11-30:09:00", until: "2026-11-30T06:00:00Z" }],
    );
    expect(nextDose(occ)?.state).toBe("snoozed");
  });
});

describe("sinceYesterday", () => {
  it("counts an observation at 23:50 yesterday local time", () => {
    // 29 Nov 23:50 IST
    expect(sinceYesterday({ ...noRecords, observations: [observation("2026-11-29T18:20:00Z")] }).readings).toBe(1);
  });

  it("does not count an observation at 23:50 two days ago", () => {
    // 28 Nov 23:50 IST
    expect(sinceYesterday({ ...noRecords, observations: [observation("2026-11-28T18:20:00Z")] }).readings).toBe(0);
  });

  it("counts a symptom recorded just after local midnight today", () => {
    // 30 Nov 00:05 IST
    expect(sinceYesterday({ ...noRecords, symptoms: [symptom("2026-11-29T18:35:00Z")] }).symptoms).toBe(1);
  });

  it("counts only what it is given and is zero when nothing was recorded", () => {
    expect(sinceYesterday(noRecords)).toEqual({ readings: 0, symptoms: 0, inbox: 0 });
  });

  it("counts inbox items only when they are supplied", () => {
    expect(sinceYesterday({ ...noRecords, inbox: [{ id: "i1", receivedAt: "2026-11-30T03:00:00Z" }, { id: "i2", receivedAt: "2026-11-27T03:00:00Z" }] }).inbox).toBe(1);
  });
});

describe("profile shapes", () => {
  it("empty profile", () => {
    const occ = occurrences([]);
    expect({ state: todayState({ activePlans: 0, occurrences: occ }), next: nextDose(occ)?.id ?? null, since: sinceYesterday(noRecords) }).toMatchInlineSnapshot(`
      {
        "next": null,
        "since": {
          "inbox": 0,
          "readings": 0,
          "symptoms": 0,
        },
        "state": "no_plan",
      }
    `);
  });

  it("partial profile: one plan, one dose reported, one reading", () => {
    const p = plan("a", { explicitTimes: ["09:00"] });
    const occ = occurrences([p], [{ id: "a:2026-11-30:09:00", profileId: PROFILE, status: "taken" }]);
    const since = sinceYesterday({ ...noRecords, observations: [observation("2026-11-30T03:00:00Z")] });
    expect({ state: todayState({ activePlans: 1, occurrences: occ }), next: nextDose(occ)?.id ?? null, since }).toMatchInlineSnapshot(`
      {
        "next": null,
        "since": {
          "inbox": 0,
          "readings": 1,
          "symptoms": 0,
        },
        "state": "all_reported",
      }
    `);
  });

  it("full profile: two plans, a snoozed dose, readings and symptoms", () => {
    const plans = [plan("a", { explicitTimes: ["09:00"] }), plan("b", { explicitTimes: ["18:00"] })];
    const occ = occurrences(plans, [], [{ id: "a:2026-11-30:09:00", until: "2026-11-30T06:00:00Z" }]);
    const since = sinceYesterday({
      ...noRecords,
      observations: [observation("2026-11-29T18:20:00Z"), observation("2026-11-30T03:00:00Z")],
      symptoms: [symptom("2026-11-29T18:35:00Z")],
    });
    expect({ state: todayState({ activePlans: 2, occurrences: occ }), next: nextDose(occ)?.id ?? null, since }).toMatchInlineSnapshot(`
      {
        "next": "a:2026-11-30:09:00",
        "since": {
          "inbox": 0,
          "readings": 2,
          "symptoms": 1,
        },
        "state": "doses_pending",
      }
    `);
  });
});
