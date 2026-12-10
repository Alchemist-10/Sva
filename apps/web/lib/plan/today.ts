import type { Observation } from "@/lib/db/observations";
import type { StoredSymptom } from "@/lib/db/symptoms";
import { localDateIn } from "./dates";
import type { Occurrence } from "./occurrences";

// The next dose is the one still open (due, snoozed or upcoming). Due doses come first so an
// overdue dose is never hidden behind a later one; ties keep the reminder order.
export function nextDose(occurrences: Occurrence[]): Occurrence | null {
  const open = occurrences.filter((o) => o.state === "due" || o.state === "snoozed" || o.state === "upcoming");
  const rank = (o: Occurrence) => (o.state === "due" ? 0 : 1);
  return [...open].sort((a, b) => rank(a) - rank(b) || a.reminderTime.localeCompare(b.reminderTime) || a.id.localeCompare(b.id))[0] ?? null;
}

// The local date before `date` (YYYY-MM-DD). Calendar arithmetic only, no clock time involved.
function previousLocalDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${prev.getUTCFullYear()}-${pad(prev.getUTCMonth() + 1)}-${pad(prev.getUTCDate())}`;
}

// Counts what was recorded from the start of yesterday (local, profile time zone) onward.
// The function only counts what it is given: the caller passes the active profile's records.
export function sinceYesterday(input: {
  now: Date;
  timeZone: string;
  observations: Observation[];
  symptoms: StoredSymptom[];
  inbox?: { id: string; receivedAt: string }[];
}): { readings: number; symptoms: number; inbox: number } {
  const start = previousLocalDate(localDateIn(input.now, input.timeZone));
  const since = (at: string) => localDateIn(at, input.timeZone) >= start;
  return {
    readings: input.observations.filter((o) => since(o.recordedAt)).length,
    symptoms: input.symptoms.filter((s) => since(s.recordedAt)).length,
    inbox: (input.inbox ?? []).filter((i) => since(i.receivedAt)).length,
  };
}

// Which empty or summary state Today shows. `no_plan` means no active medicine plan at all.
export function todayState(input: { activePlans: number; occurrences: Occurrence[] }): "no_plan" | "no_doses_today" | "all_reported" | "doses_pending" {
  if (input.activePlans === 0) return "no_plan";
  if (input.occurrences.length === 0) return "no_doses_today";
  return nextDose(input.occurrences) === null ? "all_reported" : "doses_pending";
}
