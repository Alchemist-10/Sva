import { CandidateRecord } from "@sva/contracts";
import type { ConsultationDraft } from "@/lib/consultation/model";
import { StoredReport } from "@/lib/db/doses";
import type { ProfileExport } from "@/lib/db/export";
import type { Observation } from "@/lib/db/observations";
import type { FollowUp, MeasurementTask, MedicationPlan } from "@/lib/db/plans";
import type { Profile } from "@/lib/db/profiles";
import type { StoredSymptom } from "@/lib/db/symptoms";
import { addDays, fmtDate, fmtDateLong, isLocalDate, localDateIn } from "./dates";
import { fmtDay, fmtFreq, fmtMeal, fmtQty } from "./format";
import { localTimeIn, occurrenceId, slotsFor } from "./occurrences";

// Pre-visit summary (#31, SPEC 4.5). A pure, deterministic copy of saved records:
// no advice, no interpretation, no scores. Verified instructions and patient
// reports are kept in separate sections so one is never mistaken for the other.

export const SUMMARY_NOTICE = "Demo prototype. Fictional records only.";
export const NONE = "None recorded in this period.";
export const DEFAULT_DAYS = 30;

export type SummaryRows = {
  profile: Profile;
  consultations: ConsultationDraft[];
  candidates: CandidateRecord[];
  medicationPlans: MedicationPlan[];
  followUps: FollowUp[];
  measurementTasks: MeasurementTask[];
  doseReports: StoredReport[];
  observations: Observation[];
  symptoms: StoredSymptom[];
};

export type SummaryItem = { text: string; details: string[] };
export type SummaryGroup = { heading: string; note: string | null; items: SummaryItem[] };
export type SummarySection = { heading: string; intro: string; groups: SummaryGroup[] };
export type Summary = {
  profileName: string;
  timeZone: string;
  from: string;
  to: string;
  generatedAt: string;
  rangeLabel: string;
  generatedLabel: string;
  sections: SummarySection[];
};

export type SummaryOptions = { from: string; to: string; timeZone: string; generatedAt: Date };

// The export already holds one profile's rows from one readonly transaction, each
// schema-checked and owned by that profile. Candidates and dose reports are stored
// loosely there, so they are validated here with their own schemas.
export function summaryRows(e: ProfileExport): SummaryRows {
  const own = <T extends { profileId: string }>(rows: T[]) => rows.filter((r) => r.profileId === e.profile.id);
  const parse = <T>(rows: unknown[], s: { safeParse: (v: unknown) => { success: boolean; data?: T } }) =>
    rows.flatMap((r) => {
      const p = s.safeParse(r);
      return p.success ? [p.data as T] : [];
    });
  const r = e.records;
  return {
    profile: e.profile,
    consultations: own(r.consultations as ConsultationDraft[]),
    candidates: own(parse<CandidateRecord>(r.candidates, CandidateRecord)),
    medicationPlans: own(r.medicationPlans as MedicationPlan[]),
    followUps: own(r.followUps as FollowUp[]),
    measurementTasks: own(r.measurementTasks as MeasurementTask[]),
    doseReports: own(parse<StoredReport>(r.doseReports, StoredReport)),
    observations: own(r.observations as Observation[]),
    symptoms: own(r.symptoms as StoredSymptom[]),
  };
}

// Last 30 days ending today, inclusive, in the profile time zone.
export function defaultRange(now: Date, timeZone: string): { from: string; to: string } {
  const to = localDateIn(now, timeZone);
  return { from: addDays(to, -(DEFAULT_DAYS - 1)), to };
}

export function rangeProblem(from: string, to: string, today: string): string | null {
  if (!isLocalDate(from) || !isLocalDate(to)) return "Choose a start date and an end date.";
  if (from > to) return "The start date must be on or before the end date.";
  if (to > today) return "The end date cannot be after today.";
  return null;
}

const at = (iso: string, tz: string) => `${fmtDate(localDateIn(iso, tz))} ${localTimeIn(new Date(iso), tz)}`;
const METHOD = { prescription_checked: "Prescription checked", clinician_confirmed: "Confirmed by the clinician" } as const;
const verified = (v: MedicationPlan["verification"], tz: string) => `Verified: ${METHOD[v.method]} on ${fmtDate(localDateIn(v.verifiedAt, tz))}`;
const NOTE_KIND = { lifestyle: "Lifestyle advice", patient_statement: "Patient statement", uncertain: "Uncertain instruction" } as const;
const STATE = { draft: "Draft", needs_review: "Needs review", verified: "Verified, not added to the plan yet" } as const;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

const weekdayOf = (d: string) => WEEKDAYS[new Date(`${d}T00:00:00Z`).getUTCDay()];
const medName = (p: MedicationPlan) => [p.nameRaw, fmtQty(p.strength)].filter(Boolean).join(" ");

function consultationLine(id: string, dates: Map<string, string>): string {
  const d = dates.get(id);
  return d ? `Consultation: ${fmtDate(d)}` : "Consultation date not kept";
}

function medicine(p: MedicationPlan, tz: string, dates: Map<string, string>): SummaryItem {
  const timing = p.explicitTimes?.length ? `At ${p.explicitTimes.join(", ")}` : fmtMeal(p.mealTiming);
  const freq = p.frequency === "weekly" ? `${fmtFreq(p.frequency)} on ${fmtDay(p.weekday)}` : fmtFreq(p.frequency);
  const changed = p.status === "superseded" && p.supersededAt ? ` (Changed on ${fmtDate(localDateIn(p.supersededAt, tz))})` : "";
  return {
    text: `${medName(p)}${changed}`,
    details: [
      ...(p.candidateVersion > 1 || changed ? [`Version ${p.candidateVersion}`] : []),
      `Dose: ${fmtQty(p.dose)}`,
      `Frequency: ${freq}`,
      `Timing: ${timing ?? "Not specified"}`,
      ...(p.startDate ? [`Starts: ${fmtDate(p.startDate)}`] : []),
      verified(p.verification, tz),
      consultationLine(p.consultationId, dates),
    ],
  };
}

function followUp(f: FollowUp, tz: string, dates: Map<string, string>): SummaryItem {
  const status = f.status === "reminder" ? "Follow-up reminder. Booking not confirmed." : f.status === "confirmed_booking" ? "Booking confirmed" : "Completed";
  const from = f.resolvedFrom;
  return {
    text: fmtDateLong(f.localDate),
    details: [
      `Time: ${f.localTime ?? "Not specified"}`,
      `Facility: ${f.facility ?? "Not specified"}`,
      `Status: ${status}`,
      ...(from ? [`Counted from consultation on ${fmtDate(from.consultationDate)}: ${from.amount} ${from.unit}`] : []),
      verified(f.verification, tz),
      from && !dates.has(f.consultationId) ? `Consultation: ${fmtDate(from.consultationDate)}` : consultationLine(f.consultationId, dates),
    ],
  };
}

function task(m: MeasurementTask, tz: string, dates: Map<string, string>): SummaryItem {
  return {
    text: m.metric,
    details: [
      `Frequency: ${fmtFreq(m.frequency)}`,
      `Timing: ${m.timing ?? "Not specified"}`,
      "No unit or target given",
      verified(m.verification, tz),
      consultationLine(m.consultationId, dates),
    ],
  };
}

// Dose occurrences a plan version had inside the range. A superseded version ends
// the day before it was changed (the new version owns that day). Today is left out
// so a dose that is not due yet is never counted as not reported.
function expected(p: MedicationPlan, from: string, to: string, today: string, tz: string): string[] {
  const start = [from, p.startDate ?? localDateIn(p.createdAt, tz)].sort()[1];
  let end = to < today ? to : addDays(today, -1);
  if (p.status === "superseded" && p.supersededAt) {
    const last = addDays(localDateIn(p.supersededAt, tz), -1);
    if (last < end) end = last;
  }
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (p.frequency === "weekly" && p.weekday !== weekdayOf(d)) continue;
    for (const { slot } of slotsFor(p)) out.push(occurrenceId(p.id, d, slot));
  }
  return out;
}

function doses(rows: SummaryRows, from: string, to: string, today: string, tz: string): SummaryItem[] {
  // A correction copies today's report to the new version (carriedFrom); count it once.
  const ids = new Set(rows.doseReports.map((r) => r.id));
  const reports = rows.doseReports.filter((r) => r.date >= from && r.date <= to && !(r.carriedFrom && ids.has(r.carriedFrom)));
  const plans = [...rows.medicationPlans].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const known = new Set(plans.map((p) => p.id));
  const items = plans.flatMap((p) => {
    const mine = reports.filter((r) => r.planId === p.id);
    const open = expected(p, from, to, today, tz).filter((id) => !ids.has(id)).length;
    const taken = mine.filter((r) => r.status === "taken").length;
    const skipped = mine.length - taken;
    if (!mine.length && !open) return [];
    const ver = p.candidateVersion > 1 || p.status === "superseded" ? ` (version ${p.candidateVersion})` : "";
    return [{ text: `${medName(p)}${ver}`, details: [`Taken: ${taken}`, `Skipped: ${skipped}`, `Not reported: ${open}`] }];
  });
  const orphan = reports.filter((r) => !known.has(r.planId));
  if (orphan.length) {
    const taken = orphan.filter((r) => r.status === "taken").length;
    items.push({ text: "Medicine record not found", details: [`Taken: ${taken}`, `Skipped: ${orphan.length - taken}`] });
  }
  return items;
}

function pending(c: CandidateRecord): SummaryItem | null {
  const p = c.proposal;
  if (p.kind === "note") return null;
  const [label, value] =
    p.kind === "medication"
      ? ["Medicine", p.name.value]
      : p.kind === "follow_up"
        ? ["Follow-up", p.date.value ? fmtDate(p.date.value) : null]
        : ["Measurement", p.metric.value];
  return { text: `${label}: ${value ?? "Not specified"}`, details: [`Status: ${STATE[c.state as keyof typeof STATE]}`] };
}

export function buildSummary(rows: SummaryRows, { from, to, timeZone: tz, generatedAt }: SummaryOptions): Summary {
  const today = localDateIn(generatedAt, tz);
  const dates = new Map(rows.consultations.map((c) => [c.id, localDateIn(c.createdAt, tz)]));
  const inRange = (d: string) => d >= from && d <= to;
  const byTime = <T extends { createdAt: string; id: string }>(a: T, b: T) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

  const active = rows.medicationPlans.filter((p) => p.status === "active").sort(byTime);
  const changed = rows.medicationPlans
    .filter((p) => p.status === "superseded" && p.supersededAt && inRange(localDateIn(p.supersededAt, tz)))
    .sort(byTime);
  const follow = rows.followUps
    .filter((f) => f.status !== "cancelled" && f.localDate >= from)
    .sort((a, b) => a.localDate.localeCompare(b.localDate) || byTime(a, b));
  const tasks = rows.measurementTasks.filter((m) => m.status === "active").sort(byTime);

  const symptoms = rows.symptoms
    .filter((s) => inRange(localDateIn(s.recordedAt, tz)))
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id));
  const obs = rows.observations
    .filter((o) => inRange(o.measuredLocalDate))
    .sort((a, b) => a.measuredAt.localeCompare(b.measuredAt) || a.id.localeCompare(b.id));

  const open = rows.candidates
    .filter((c) => c.state !== "applied" && c.state !== "rejected")
    .sort((a, b) => a.consultationId.localeCompare(b.consultationId) || a.proposal.id.localeCompare(b.proposal.id));
  const notes = open.flatMap((c) =>
    c.proposal.kind === "note"
      ? [{ text: c.proposal.text, details: [NOTE_KIND[c.proposal.noteKind], consultationLine(c.consultationId, dates)] }]
      : [],
  );
  const items = open.flatMap((c) => {
    const i = pending(c);
    return i ? [{ ...i, details: [...i.details, consultationLine(c.consultationId, dates)] }] : [];
  });

  return {
    profileName: rows.profile.displayName,
    timeZone: tz,
    from,
    to,
    generatedAt: generatedAt.toISOString(),
    rangeLabel: `${fmtDate(from)} to ${fmtDate(to)} (${tz})`,
    generatedLabel: `Generated ${at(generatedAt.toISOString(), tz)} (${tz})`,
    sections: [
      {
        heading: "Verified instructions",
        intro: "Checked against a prescription or confirmed by the clinician before they were added. Current plan, plus changes in this period.",
        groups: [
          { heading: "Medicines", note: null, items: [...active, ...changed].map((p) => medicine(p, tz, dates)) },
          { heading: "Follow-ups", note: null, items: follow.map((f) => followUp(f, tz, dates)) },
          { heading: "Measurement tasks", note: null, items: tasks.map((m) => task(m, tz, dates)) },
        ],
      },
      {
        heading: "Reported by the patient",
        intro: "Self-reported in Sva. Not checked by a clinician.",
        groups: [
          {
            heading: "Dose reports",
            note: "Not reported means no report was saved in Sva. Today's doses are not counted as not reported.",
            items: doses(rows, from, to, today, tz),
          },
          {
            heading: "Symptoms",
            note: null,
            items: symptoms.map((s) => ({
              text: s.description,
              details: [`Onset: ${s.onset.raw}${s.onset.localDate ? ` (${fmtDate(s.onset.localDate)})` : ""}`, `Recorded: ${at(s.recordedAt, tz)}`],
            })),
          },
          {
            heading: "Measurements",
            note: null,
            items: obs.map((o) => ({
              text: `${o.metric}: ${o.valueRaw} ${o.unit}`,
              details: [`Measured: ${at(o.measuredAt, tz)}`, ...(o.context ? [`Context: ${o.context}`] : [])],
            })),
          },
        ],
      },
      {
        heading: "Still to review",
        intro: "Not verified and not part of the care plan. Shown exactly as saved. All open items, not only this period.",
        groups: [
          { heading: "Notes kept for review", note: null, items: notes },
          { heading: "Instructions not yet added", note: null, items },
        ],
      },
    ],
  };
}

// Plain text keeps the file self-contained and readable anywhere, and user text
// (symptoms, notes) can never become markup.
export function summaryText(s: Summary): string {
  const out = ["Sva pre-visit summary", SUMMARY_NOTICE, "", `Profile: ${s.profileName}`, `Period: ${s.rangeLabel}`, s.generatedLabel];
  for (const sec of s.sections) {
    out.push("", sec.heading.toUpperCase(), sec.intro);
    for (const g of sec.groups) {
      out.push("", `${g.heading}:`);
      if (g.note) out.push(g.note);
      if (!g.items.length) out.push(`  ${NONE}`);
      for (const i of g.items) out.push(`- ${i.text}`, ...i.details.map((d) => `    ${d}`));
    }
  }
  return `${out.join("\n")}\n`;
}

// "sva-summary-Meera-2026-11-01-to-2026-11-30.txt". Characters unsafe in file names become "-".
export const summaryFileName = (s: Summary) => `sva-summary-${s.profileName.replace(/[\\/:*?"<>|\s]+/g, "-")}-${s.from}-to-${s.to}.txt`;
