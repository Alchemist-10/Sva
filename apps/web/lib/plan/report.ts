import type { MedicationPlan } from "@/lib/db/plans";
import type { Occurrence } from "./occurrences";

// What a spoken or typed adherence report carries. Both parts are optional.
export type ReportTarget = { medicine?: string; slot?: string };

export type Resolution = { kind: "one"; occurrence: Occurrence } | { kind: "none" } | { kind: "many"; options: Occurrence[] };

const norm = (s: string) => s.trim().toLocaleLowerCase();

// Slot hint matches the stored slot ("08:00", "after-breakfast") or the meal it
// is relative to ("breakfast"). No other mapping: "morning" is never guessed.
const slotMatches = (o: Occurrence, s: string) => norm(o.slot) === s || o.mealTiming?.meal === s;

// Resolves a report to exactly one of today's occurrences, or says why it cannot.
// The medicine name is compared with the plan's exact source name, never translated.
export function resolveReport(occurrences: Occurrence[], plans: MedicationPlan[], target: ReportTarget): Resolution {
  const byId = new Map(plans.map((p) => [p.id, p]));
  const name = target.medicine ? norm(target.medicine) : null;
  const slot = target.slot ? norm(target.slot) : null;
  const options = occurrences.filter((o) => {
    const p = byId.get(o.planId);
    if (!p) return false;
    if (name && norm(p.nameRaw) !== name) return false;
    return !slot || slotMatches(o, slot);
  });
  if (options.length === 0) return { kind: "none" };
  if (options.length === 1) return { kind: "one", occurrence: options[0] };
  return { kind: "many", options };
}
