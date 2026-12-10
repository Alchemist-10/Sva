import { SharedSummary } from "@sva/contracts";
import { describe, expect, it } from "vitest";
import type { Occurrence } from "../lib/plan/occurrences";
import { buildSharedSummary, summaryHash, type SummaryInput } from "../lib/sharing/summary";

const SUBJECT = "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c01";
const PLAN = "7a1d2e3f-4b5c-4d6e-8f70-123456789abc";
const NOW = new Date("2026-12-09T20:00:00Z"); // 2026-12-10 in Asia/Kolkata

const occ = (id: string, state: Occurrence["state"], over: Partial<Occurrence> = {}): Occurrence => ({
  id,
  planId: PLAN,
  profileId: SUBJECT,
  date: "2026-12-10",
  slot: "08:00",
  medicalTime: "08:00",
  mealTiming: null,
  reminderTime: "08:00",
  reminderChosen: true,
  state,
  ...over,
});

const input = (over: Partial<SummaryInput> = {}): SummaryInput => ({
  subjectId: SUBJECT,
  now: NOW,
  timeZone: "Asia/Kolkata",
  occurrences: [occ("o1", "taken"), occ("o2", "due")],
  medicineLabels: { [PLAN]: "Amlodipine 5 mg" },
  nextFollowUp: { date: "2026-12-20", time: "10:30", facility: "District clinic" },
  readings: [{ metric: "blood pressure", value: "128/82", unit: "mmHg", recordedAt: "2026-12-09T06:00:00Z" }],
  shareReadings: false,
  ...over,
});

describe("buildSharedSummary", () => {
  it("maps dose states, with snoozed shown as due", () => {
    const states: Occurrence["state"][] = ["taken", "skipped", "not_reported", "due", "snoozed", "upcoming"];
    const s = buildSharedSummary(input({ occurrences: states.map((st, i) => occ(`o${i}`, st)) }));
    expect(s.doses.map((d) => d.status)).toEqual(["taken", "skipped", "not_reported", "due", "due", "upcoming"]);
    expect(s.doses[0]).toEqual({ occurrenceId: "o0", medicineLabel: "Amlodipine 5 mg", slotTime: "08:00", status: "taken" });
  });

  it("uses the reminder time for meal-relative doses", () => {
    const s = buildSharedSummary(input({ occurrences: [occ("m", "upcoming", { medicalTime: null, slot: "after-breakfast", reminderTime: "08:30" })] }));
    expect(s.doses[0].slotTime).toBe("08:30");
  });

  it("caps doses at the contract maximum", () => {
    const many = Array.from({ length: 60 }, (_, i) => occ(`o${i}`, "due"));
    expect(buildSharedSummary(input({ occurrences: many })).doses).toHaveLength(50);
  });

  it("leaves readings null unless the owner switched them on", () => {
    expect(buildSharedSummary(input()).readings).toBeNull();
    expect(buildSharedSummary(input({ shareReadings: true })).readings).toEqual([
      { metric: "blood pressure", value: "128/82", unit: "mmHg", recordedAt: "2026-12-09T06:00:00Z" },
    ]);
  });

  it("drops an over-long reading and still builds the doses", () => {
    const s = buildSharedSummary(
      input({
        shareReadings: true,
        readings: [
          { metric: "blood pressure", value: "9".repeat(41), unit: "mmHg", recordedAt: "2026-12-09T06:00:00Z" },
          { metric: "pulse", value: "72", unit: "bpm", recordedAt: "2026-12-09T06:00:00Z" },
        ],
      }),
    );
    expect(s.readings).toEqual([{ metric: "pulse", value: "72", unit: "bpm", recordedAt: "2026-12-09T06:00:00Z" }]);
    expect(s.doses).toHaveLength(2);
    expect(SharedSummary.safeParse(s).success).toBe(true);
  });

  it("truncates an over-long medicine label to 120 code points", () => {
    const s = buildSharedSummary(input({ medicineLabels: { [PLAN]: "\u{1F48A}".repeat(130) } }));
    expect(s.doses[0].medicineLabel).toBe("\u{1F48A}".repeat(120));
    expect(SharedSummary.safeParse(s).success).toBe(true);
  });

  it("leaves out a dose whose medicine has no name", () => {
    expect(buildSharedSummary(input({ medicineLabels: {} })).doses).toEqual([]);
  });

  it("output passes the shared contract and rejects extra keys", () => {
    const s = buildSharedSummary(input({ shareReadings: true }));
    expect(SharedSummary.parse(s)).toEqual(s);
    expect(SharedSummary.safeParse({ ...s, transcript: "free text" }).success).toBe(false);
  });

  it("only has the allowlisted fields and sets the local date and fixed values", () => {
    const s = buildSharedSummary(input());
    expect(Object.keys(s).sort()).toEqual(["doses", "emergencyCard", "generatedAt", "localDate", "nextFollowUp", "readings", "schemaVersion", "subjectId", "timezone"]);
    expect(Object.keys(s.doses[0]).sort()).toEqual(["medicineLabel", "occurrenceId", "slotTime", "status"]);
    expect(s).toMatchObject({ schemaVersion: "1.0", localDate: "2026-12-10", timezone: "Asia/Kolkata", emergencyCard: null, generatedAt: NOW.toISOString() });
  });

  it("uses no interpretation words", () => {
    const s = buildSharedSummary(input({ shareReadings: true }));
    expect(JSON.stringify(s)).not.toMatch(/\b(missed|high|normal|improving|low|abnormal)\b/i);
  });
});

describe("summaryHash", () => {
  it("is a SHA-256 hex digest", async () => {
    expect(await summaryHash(buildSharedSummary(input()))).toMatch(/^[0-9a-f]{64}$/);
  });

  it("ignores generatedAt", async () => {
    const a = buildSharedSummary(input({ now: NOW }));
    const b = buildSharedSummary(input({ now: new Date("2026-12-09T20:05:00Z") }));
    expect(a.generatedAt).not.toBe(b.generatedAt);
    expect(await summaryHash(a)).toBe(await summaryHash(b));
  });

  it("changes when a dose status changes", async () => {
    const a = buildSharedSummary(input({ occurrences: [occ("o1", "due")] }));
    const b = buildSharedSummary(input({ occurrences: [occ("o1", "taken")] }));
    expect(await summaryHash(a)).not.toBe(await summaryHash(b));
  });
});
