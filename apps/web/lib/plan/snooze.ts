import type { MedicationPlan } from "@/lib/db/plans";
import { SNOOZE_MINUTES, type SnoozeMinutes } from "@/lib/db/snoozes";
import { localDateIn } from "./dates";
import type { Occurrence } from "./occurrences";
import { type ReportTarget, type Resolution, resolveReport } from "./report";

// When a snooze of `minutes` chosen at `previewedAt` ends (UTC instant).
export const snoozeEnd = (previewedAt: Date, minutes: SnoozeMinutes) => new Date(previewedAt.getTime() + minutes * 60_000).toISOString();

// Only choices that end before local midnight in the profile time zone.
export const snoozeChoices = (now: Date, timeZone: string): SnoozeMinutes[] =>
  SNOOZE_MINUTES.filter((m) => localDateIn(snoozeEnd(now, m), timeZone) === localDateIn(now, timeZone));

// "Remind me in one hour": picks exactly one current reminder (due or snoozed)
// with the same matching as reports, or returns none/many so the caller asks which.
export function resolveSnooze(occurrences: Occurrence[], plans: MedicationPlan[], target: ReportTarget): Resolution {
  return resolveReport(
    occurrences.filter((o) => o.state === "due" || o.state === "snoozed"),
    plans,
    target,
  );
}
