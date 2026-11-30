import {
  CandidateRecord,
  ConsultationReview,
  CRITICAL_FIELDS,
  type Evidence,
  MeasurementTaskProposal,
  type TranscriptRevision,
} from "@sva/contracts";
import type { z } from "zod";
import { candidateRecord, type Verification } from "./medication";

export type MeasurementProposal = z.infer<typeof MeasurementTaskProposal>;
export type MsField = (typeof CRITICAL_FIELDS.measurement_task)[number];
export const MS_FIELDS = CRITICAL_FIELDS.measurement_task;

export const MS_LABELS: Record<MsField, string> = { metric: "What to measure", frequency: "How often", timing: "When" };
export const MS_FREQ = { daily: "Daily", twice_daily: "Twice daily", weekly: "Weekly" } as const;

// Raw form values; empty string means "not specified". There are deliberately
// no unit or target fields: they are never invented (SPEC 4.3).
export type MsForm = { metric: string; frequency: "" | keyof typeof MS_FREQ; timing: string };
export const EMPTY_MS: MsForm = { metric: "", frequency: "", timing: "" };

export function buildMeasurement(id: string, f: MsForm, evidence: Partial<Record<MsField, Evidence>>) {
  const v: Record<MsField, string | null> = { metric: f.metric.trim() || null, frequency: f.frequency || null, timing: f.timing.trim() || null };
  const fields = Object.fromEntries(
    MS_FIELDS.map((k) => [
      k,
      v[k] === null
        ? { status: "missing", origin: "user_edit", evidence: null, value: null }
        : { status: "present", origin: "user_edit", evidence: evidence[k] ?? null, value: v[k] },
    ]),
  );
  return MeasurementTaskProposal.safeParse({ id, kind: "measurement_task", uncertainty: [], ...fields });
}

// SPEC: weekly schedules need an explicit weekday, and the measurement
// contract has no weekday field, so weekly tasks stay pending.
export const WEEKLY_PENDING = "weekly measurement needs a weekday";

const EXPLAIN: [RegExp, string][] = [
  [/individually attested/, "Check every field, including the ones marked Not specified."],
  [/missing critical field/, "What to measure and how often are required."],
  [/weekly measurement/, "Weekly measurement tasks are not supported yet because the day of the week can't be recorded. Keep it pending and ask the clinician."],
  [/ambiguous/, "A field is ambiguous. Correct it before verifying."],
  [/clinician-labeled|attributed to the clinician/, "Only text labeled as the Doctor can support a verified instruction."],
  [/quote does not match|different transcript revision|unknown segment/, "The selected text no longer matches the transcript. Select it again."],
];

export const explainMeasurement = (msg: string) =>
  EXPLAIN.find(([re]) => re.test(msg))?.[1] ?? "This measurement task can't be confirmed yet. Check each field.";

export function measurementBlockers(t: TranscriptRevision, p: MeasurementProposal, v: Verification | null): string[] {
  const out: string[] = [];
  for (const k of MS_FIELDS)
    if (p[k].status === "present" && !p[k].evidence) out.push(`${MS_LABELS[k]}: select the words in the transcript that say this.`);
  if (p.frequency.value === "weekly") out.push(explainMeasurement(WEEKLY_PENDING));
  const rec = candidateRecord(t, p, 1, v);
  if (rec.attribution !== "doctor")
    out.push("Label the paragraphs you selected as Doctor in the transcript. Only the clinician's instructions can be confirmed.");
  if (out.length || !v) return out;
  const r = CandidateRecord.safeParse(rec);
  if (!r.success) return [explainMeasurement(r.error.issues[0]?.message ?? "")];
  const review = ConsultationReview.safeParse({ consultationId: t.consultationId, profileId: t.profileId, transcript: t, candidates: [rec] });
  if (!review.success) return [explainMeasurement(review.error.issues[0]?.message ?? "")];
  return [];
}
