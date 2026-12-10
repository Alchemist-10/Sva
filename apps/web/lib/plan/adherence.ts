import type { MedicationPlan } from "@/lib/db/plans";
import { addDays, localDateIn } from "./dates";
import { type DoseReport, todaysOccurrences } from "./occurrences";

// A day with no scheduled slot has `slots: []` and renders blank, never "not reported".
export type DayCell = { date: string; slots: { slot: string; state: "taken" | "skipped" | "not_reported" }[] };
// A correction (#14) that changed the plan on `date`; earlier reports stay counted.
export type Boundary = { date: string; fromVersion: number; toVersion: number };
export type AdherenceRow = { candidateId: string; name: string; strength: MedicationPlan["strength"]; cells: DayCell[]; boundaries: Boundary[] };

// Report ids are "<planId>:<YYYY-MM-DD>:<slot>" and plan ids are "<candidateId>:v<n>".
const REPORT_ID = /^(.+?):(\d{4}-\d{2}-\d{2}):(.+)$/;
const candidateOf = (planId: string) => planId.replace(/:v\d+$/, "");

// The version that applied on `date`: created on or before it, and not superseded before it.
// A correction made on `date` therefore replaces the earlier version on that same day.
function versionInForce(versions: MedicationPlan[], date: string, timeZone: string): MedicationPlan | null {
  let found: MedicationPlan | null = null;
  for (const v of versions) {
    if (localDateIn(v.createdAt, timeZone) > date) continue;
    if (v.supersededAt && localDateIn(v.supersededAt, timeZone) <= date) continue;
    if (!found || v.candidateVersion > found.candidateVersion) found = v;
  }
  return found;
}

export function buildAdherence(input: { plans: MedicationPlan[]; reports: DoseReport[]; now: Date; timeZone: string; days?: number }): AdherenceRow[] {
  const { plans, reports, now, timeZone } = input;
  const days = input.days ?? 14;
  const today = localDateIn(now, timeZone);
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
  const profiles = new Set(plans.map((p) => p.profileId));

  // Reports are matched by exact occurrence id first, then by medicine and slot so an earlier version's report still counts.
  const byId = new Map<string, "taken" | "skipped">();
  const byKey = new Map<string, "taken" | "skipped">();
  for (const r of reports) {
    if (!profiles.has(r.profileId)) continue;
    byId.set(r.id, r.status);
    const m = REPORT_ID.exec(r.id);
    if (m && !byKey.has(`${candidateOf(m[1])}:${m[2]}:${m[3]}`)) byKey.set(`${candidateOf(m[1])}:${m[2]}:${m[3]}`, r.status);
  }

  const groups = new Map<string, MedicationPlan[]>();
  for (const p of [...plans].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) groups.set(p.candidateId, [...(groups.get(p.candidateId) ?? []), p]);

  return [...groups.entries()].map(([candidateId, versions]) => {
    const sorted = [...versions].sort((a, b) => a.candidateVersion - b.candidateVersion);
    const latest = sorted[sorted.length - 1];
    const cells = dates.map((date): DayCell => {
      const v = versionInForce(sorted, date, timeZone);
      // A correction made on `date` supersedes a version that was still in force that morning, so its slots still count for `date`.
      const supersededToday = sorted.filter((s) => s.supersededAt && localDateIn(s.supersededAt, timeZone) === date);
      if (!v && supersededToday.length === 0) return { date, slots: [] };
      const slots = new Map<string, "taken" | "skipped" | "not_reported">();
      for (const plan of [...supersededToday, ...(v ? [v] : [])]) {
        // shortcut: valid for zones within UTC-11..+11, upgrade if wider zones are supported
        const occurrences = todaysOccurrences([{ ...plan, status: "active" }], [], {}, new Date(`${date}T12:00:00Z`), timeZone);
        for (const o of occurrences) {
          const state = byId.get(o.id) ?? byKey.get(`${candidateId}:${date}:${o.slot}`) ?? "not_reported";
          // A reported state from either version wins over not_reported for the same slot.
          const prev = slots.get(o.slot);
          if (prev === undefined || prev === "not_reported") slots.set(o.slot, state);
        }
      }
      return { date, slots: [...slots].map(([slot, state]) => ({ slot, state })) };
    });
    const boundaries: Boundary[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const date = localDateIn(sorted[i].createdAt, timeZone);
      if (date < dates[0] || date > today) continue;
      boundaries.push({ date, fromVersion: sorted[i - 1].candidateVersion, toVersion: sorted[i].candidateVersion });
    }
    return { candidateId, name: latest.nameRaw, strength: latest.strength, cells, boundaries };
  });
}
