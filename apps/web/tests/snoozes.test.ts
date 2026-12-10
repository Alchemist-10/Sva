import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { DoseRepository } from "../lib/db/doses";
import { openDb } from "../lib/db/idb";
import type { MedicationPlan } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { SnoozeRejected } from "../lib/db/snoozes";
import { todaysOccurrences } from "../lib/plan/occurrences";
import { resolveSnooze, snoozeChoices, snoozeEnd } from "../lib/plan/snooze";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const TZ = "Asia/Kolkata";
const at = (localDate: string, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(Date.parse(`${localDate}T00:00:00Z`) + (h * 60 + m - 330) * 60_000);
};
const later = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);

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
const NINE = at("2026-11-30", "09:00");
const id = `${twice.id}:2026-11-30:08:00`;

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

const raw = (db: IDBDatabase, store: string) =>
  new Promise<unknown[]>((r) => (db.transaction(store).objectStore(store).getAll().onsuccess = (e) => r((e.target as IDBRequest<unknown[]>).result)));

const input = (o: { minutes?: number; previewedAt?: Date; now?: Date; occurrenceId?: string; activeProfileId?: string; until?: string } = {}) => {
  const previewedAt = o.previewedAt ?? NINE;
  const minutes = o.minutes ?? 60;
  return {
    activeProfileId: o.activeProfileId ?? MEERA,
    occurrenceId: o.occurrenceId ?? id,
    minutes,
    until: o.until ?? new Date(previewedAt.getTime() + minutes * 60_000).toISOString(),
    previewedAt,
    now: o.now ?? previewedAt,
  };
};

describe("resolving 'remind me in one hour' to one current reminder", () => {
  const plans = [base, twice];
  // 09:40: amlodipine 08:00 and metformin (reminder 09:30) are both due; 20:00 is upcoming.
  const now = at("2026-11-30", "09:40");
  const today = todaysOccurrences(plans, [], {}, now, TZ);

  it("ambiguous: two due doses and no hint asks which", () => {
    const r = resolveSnooze(today, plans, {});
    expect(r.kind).toBe("many");
    expect(r.kind === "many" && r.options.map((o) => o.planId).sort()).toEqual([base.id, twice.id].sort());
  });

  it("one match: a medicine hint picks one; upcoming doses are not current reminders", () => {
    expect(resolveSnooze(today, plans, { medicine: "amlodipine" })).toMatchObject({ kind: "one", occurrence: { id } });
    expect(resolveSnooze(today, plans, { slot: "breakfast" })).toMatchObject({ kind: "one", occurrence: { planId: base.id } });
  });

  it("no match: unknown medicine, an upcoming slot, or nothing current", () => {
    expect(resolveSnooze(today, plans, { medicine: "aspirin" })).toEqual({ kind: "none" });
    expect(resolveSnooze(today, plans, { medicine: "amlodipine", slot: "20:00" })).toEqual({ kind: "none" });
    expect(resolveSnooze(todaysOccurrences(plans, [], {}, at("2026-11-30", "07:00"), TZ), plans, {})).toEqual({ kind: "none" });
  });

  it("a snoozed reminder still counts as current; a reported one does not", () => {
    const snoozed = todaysOccurrences([twice], [], {}, now, TZ, [{ id, until: later(now, 30).toISOString() }]);
    expect(resolveSnooze(snoozed, [twice], { medicine: "amlodipine" })).toMatchObject({ kind: "one", occurrence: { id, state: "snoozed" } });
    const reported = todaysOccurrences([twice], [{ id, profileId: MEERA, status: "taken" }], {}, now, TZ);
    expect(resolveSnooze(reported, [twice], {})).toEqual({ kind: "none" });
  });
});

describe("snooze choices", () => {
  it("offers only choices that end before local midnight", () => {
    expect(snoozeChoices(NINE, TZ)).toEqual([15, 30, 60]);
    expect(snoozeChoices(at("2026-11-30", "23:10"), TZ)).toEqual([15, 30]);
    expect(snoozeChoices(at("2026-11-30", "23:40"), TZ)).toEqual([15]);
    expect(snoozeChoices(at("2026-11-30", "23:50"), TZ)).toEqual([]);
    expect(snoozeEnd(NINE, 60)).toBe(at("2026-11-30", "10:00").toISOString());
  });
});

describe("DoseRepository.snooze", () => {
  it("stores one snooze; plan and reminder preference are unchanged after reload; snoozed, then due, then not reported", async () => {
    const { f, db, doses } = await setup([base, twice]);
    await doses.setReminder(MEERA, base.id, "after-breakfast", "08:45");
    const plansBefore = JSON.stringify(await raw(db, "medicationPlans"));
    const prefsBefore = JSON.stringify(await raw(db, "reminderPrefs"));

    const r = await doses.snooze(input({ now: later(NINE, 1) }));
    const row = {
      id,
      profileId: MEERA,
      planId: twice.id,
      date: "2026-11-30",
      slot: "08:00",
      minutes: 60,
      until: at("2026-11-30", "10:00").toISOString(),
      createdAt: later(NINE, 1).toISOString(),
    };
    const stamped = { ...row, updatedAt: row.createdAt, rev: 1, deviceId: r.snooze.deviceId };
    expect(r).toEqual({ snooze: stamped, created: true });
    expect(await raw(db, "snoozes")).toEqual([stamped]);
    expect(await raw(db, "doseReports")).toEqual([]);
    db.close();

    const db2 = await openDb(f);
    const d2 = new DoseRepository(db2);
    expect(JSON.stringify(await raw(db2, "medicationPlans"))).toBe(plansBefore);
    expect(JSON.stringify(await raw(db2, "reminderPrefs"))).toBe(prefsBefore);
    const snoozes = await d2.snoozes(MEERA);
    expect(snoozes).toEqual([{ id, until: row.until }]);
    expect(await d2.snoozes(ARJUN)).toEqual([]);
    const prefs = await d2.reminderPrefs(MEERA);
    const one = (hhmm: string) => todaysOccurrences([twice], [], prefs, at("2026-11-30", hhmm), TZ, snoozes).find((o) => o.id === id)!;
    expect(one("09:59")).toMatchObject({ state: "snoozed", snoozedUntil: row.until, medicalTime: "08:00", reminderTime: "08:00" });
    expect(one("10:00")).toMatchObject({ state: "due", medicalTime: "08:00", reminderTime: "08:00" });
    expect(one("10:00").snoozedUntil).toBeUndefined();
    expect(one("11:59").state).toBe("due");
    expect(one("12:00").state).toBe("not_reported");
    // The other dose and the meal-relative reminder preference are not affected.
    expect(todaysOccurrences([base], [], prefs, at("2026-11-30", "09:30"), TZ, snoozes)[0]).toMatchObject({ reminderTime: "08:45", state: "due" });
  });

  it("replaying the identical confirmation writes nothing; a new choice replaces the snooze", async () => {
    const { db, doses } = await setup([twice]);
    const first = await doses.snooze(input());
    const before = await raw(db, "snoozes");
    const again = await doses.snooze(input({ now: later(NINE, 2) }));
    expect(again).toEqual({ snooze: first.snooze, created: false });
    expect(await raw(db, "snoozes")).toEqual(before);
    const next = await doses.snooze(input({ minutes: 15, previewedAt: later(NINE, 3) }));
    expect(next.created).toBe(true);
    expect(await raw(db, "snoozes")).toEqual([next.snooze]);
    expect(next.snooze.until).toBe(at("2026-11-30", "09:18").toISOString());
  });

  it("rejects an expired preview, a future preview and a time that does not match the preview", async () => {
    const { db, doses } = await setup([twice]);
    await expect(doses.snooze(input({ now: later(NINE, 6) }))).rejects.toThrow("preview expired");
    await expect(doses.snooze(input({ now: later(NINE, -1) }))).rejects.toThrow("preview expired");
    await expect(doses.snooze(input({ until: later(NINE, 90).toISOString() }))).rejects.toThrow("snooze time does not match the preview");
    await expect(doses.snooze(input({ minutes: 45 }))).rejects.toThrow("not a snooze choice");
    expect(await raw(db, "snoozes")).toEqual([]);
    expect((await doses.snooze(input({ now: later(NINE, 5) }))).created).toBe(true);
  });

  it("rejects a snooze that ends after local midnight", async () => {
    const { db, doses } = await setup([twice]);
    const late = at("2026-11-30", "23:30");
    const e = await doses.snooze(input({ previewedAt: late })).catch((x) => x);
    expect(e).toBeInstanceOf(SnoozeRejected);
    expect(e.reason).toBe("snooze ends after midnight");
    expect((await doses.snooze(input({ previewedAt: late, minutes: 15 }))).created).toBe(true);
    expect(await raw(db, "snoozes")).toHaveLength(1);
  });

  it("a reported dose cannot be snoozed", async () => {
    const { db, doses } = await setup([twice]);
    await doses.report({ activeProfileId: MEERA, occurrenceId: id, status: "taken", now: NINE });
    await expect(doses.snooze(input())).rejects.toThrow("dose is already reported");
    expect(await raw(db, "snoozes")).toEqual([]);
  });

  it("rejects another profile, a superseded plan, yesterday's dose and unknown doses", async () => {
    const old = { ...twice, status: "superseded" as const };
    const v2 = { ...twice, id: twice.id.replace(":v1", ":v2"), candidateVersion: 2 };
    const { db, doses } = await setup([old, v2]);
    await expect(doses.snooze(input())).rejects.toThrow("plan is no longer active");
    await expect(doses.snooze(input({ occurrenceId: `${v2.id}:2026-11-30:08:00`, activeProfileId: ARJUN }))).rejects.toThrow("dose belongs to another profile");
    await expect(doses.snooze(input({ occurrenceId: `${v2.id}:2026-11-29:08:00` }))).rejects.toThrow("dose is not in today's schedule");
    await expect(doses.snooze(input({ occurrenceId: "nope" }))).rejects.toThrow("unknown dose");
    expect(await raw(db, "snoozes")).toEqual([]);
    expect((await doses.snooze(input({ occurrenceId: `${v2.id}:2026-11-30:08:00` }))).created).toBe(true);
  });
});
