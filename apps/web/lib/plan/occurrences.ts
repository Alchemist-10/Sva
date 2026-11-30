import type { MedicationPlan } from "@/lib/db/plans";
import { localDateIn } from "./dates";

// Default reminder per meal for meal-relative doses until the user picks one.
// It is a reminder preference, never shown or stored as a prescribed time.
export const DEFAULT_REMINDER = { breakfast: "09:30", lunch: "13:30", dinner: "20:30", food: "09:30" } as const;
// A dose is "due" for this long after its reminder time, then "not reported".
export const DUE_WINDOW_MIN = 120;

export type DoseState = "upcoming" | "due" | "snoozed" | "not_reported" | "taken" | "skipped";
export type DoseReport = { id: string; profileId: string; status: "taken" | "skipped" };
// A snooze (#23) for one occurrence: `until` is a UTC instant.
export type DoseSnooze = { id: string; until: string };

export type Occurrence = {
  id: string;
  planId: string;
  profileId: string;
  date: string;
  slot: string;
  // Prescribed clock time, or null for meal-relative doses.
  medicalTime: string | null;
  mealTiming: MedicationPlan["mealTiming"];
  reminderTime: string;
  reminderChosen: boolean;
  state: DoseState;
  // Only while snoozed: when this occurrence shows as due again (UTC instant).
  snoozedUntil?: string;
};

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function localTimeIn(at: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("hour")}:${get("minute")}`;
}

const weekdayOf = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};

export const occurrenceId = (planId: string, date: string, slot: string) => `${planId}:${date}:${slot}`;

export const mealSlot = (m: NonNullable<MedicationPlan["mealTiming"]>) => `${m.relation}-${m.meal}`;

// Slots for one plan on one day: explicit prescribed times, otherwise one meal-relative slot.
export function slotsFor(p: MedicationPlan): { slot: string; medicalTime: string | null }[] {
  if (p.explicitTimes?.length) return p.explicitTimes.map((t) => ({ slot: t, medicalTime: t }));
  if (p.mealTiming) return [{ slot: mealSlot(p.mealTiming), medicalTime: null }];
  return [];
}

function applies(p: MedicationPlan, date: string, timeZone: string): boolean {
  if (p.status !== "active") return false;
  const start = p.startDate ?? localDateIn(p.createdAt, timeZone);
  if (date < start) return false;
  if (p.frequency === "weekly") return p.weekday === weekdayOf(date);
  return true;
}

// Today's dose occurrences in the profile's time zone. Deterministic: the same
// plans, reports, preferences and clock always give the same ids and states.
export function todaysOccurrences(
  plans: MedicationPlan[],
  reports: DoseReport[],
  reminderPrefs: Record<string, string>,
  now: Date,
  timeZone: string,
  snoozes: DoseSnooze[] = [],
): Occurrence[] {
  const date = localDateIn(now, timeZone);
  const nowMin = minutes(localTimeIn(now, timeZone));
  const reported = new Map(reports.map((r) => [r.id, r.status]));
  const snoozed = new Map(snoozes.map((s) => [s.id, Date.parse(s.until)]));
  return plans
    .filter((p) => applies(p, date, timeZone))
    .flatMap((p) =>
      slotsFor(p).map(({ slot, medicalTime }): Occurrence => {
        const id = occurrenceId(p.id, date, slot);
        const pref = reminderPrefs[`${p.id}:${slot}`];
        const reminderTime = medicalTime ?? pref ?? (p.mealTiming ? DEFAULT_REMINDER[p.mealTiming.meal] : "09:30");
        const at = minutes(reminderTime);
        const base: DoseState = nowMin < at ? "upcoming" : nowMin < at + DUE_WINDOW_MIN ? "due" : "not_reported";
        const o = { id, planId: p.id, profileId: p.profileId, date, slot, medicalTime, mealTiming: p.mealTiming, reminderTime, reminderChosen: !medicalTime && !!pref };
        const r = reported.get(id);
        if (r) return { ...o, state: r };
        // A snooze delays only this occurrence: snoozed until its end, then due for
        // DUE_WINDOW_MIN, then back to the normal schedule. Medical and reminder times stay unchanged.
        const until = snoozed.get(id);
        if (until !== undefined && !Number.isNaN(until)) {
          if (now.getTime() < until) return { ...o, state: "snoozed" as const, snoozedUntil: new Date(until).toISOString() };
          if (now.getTime() < until + DUE_WINDOW_MIN * 60_000) return { ...o, state: "due" as const };
        }
        return { ...o, state: base };
      }),
    )
    .sort((a, b) => a.reminderTime.localeCompare(b.reminderTime) || a.id.localeCompare(b.id));
}

// A report made today for an earlier version of the same medicine (#14). A correction that keeps
// the slot carries the report over; when the slot changed nothing is carried, so the new dose
// must not look plainly due.
export function earlierVersionReport(o: Occurrence, plan: MedicationPlan, reports: DoseReport[]): DoseReport | null {
  if (o.state === "taken" || o.state === "skipped") return null;
  const base = `${plan.candidateId}:v`;
  return (
    reports.find((r) => {
      const m = /^(.+?):(\d{4}-\d{2}-\d{2}):/.exec(r.id);
      return !!m && m[2] === o.date && m[1] !== plan.id && m[1].startsWith(base) && /^\d+$/.test(m[1].slice(base.length));
    }) ?? null
  );
}
