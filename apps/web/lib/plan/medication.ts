import {
  CandidateRecord,
  ConsultationReview,
  CRITICAL_FIELDS,
  type Evidence,
  MedicationProposal,
  type Proposal,
  proposalEvidence,
  type TranscriptRevision,
} from "@sva/contracts";
import type { z } from "zod";

export type MedicationProposal = z.infer<typeof MedicationProposal>;
export type MedField = (typeof CRITICAL_FIELDS.medication)[number];
export const MED_FIELDS = CRITICAL_FIELDS.medication;
export type Method = "prescription_checked" | "clinician_confirmed";

export const FIELD_LABELS: Record<MedField, string> = {
  name: "Medicine name",
  strength: "Strength",
  dose: "Dose",
  frequency: "Frequency",
  weekday: "Day of the week",
  mealTiming: "Timing with meals",
  explicitTimes: "Clock times",
  startDate: "Start date",
};

// Raw form values; empty string means "not specified".
export type MedForm = {
  name: string;
  strengthValue: string;
  strengthUnit: string;
  doseValue: string;
  doseUnit: string;
  frequency: "" | "daily" | "twice_daily" | "weekly";
  weekday: "" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
  mealRelation: "" | "before" | "after" | "with";
  meal: "" | "breakfast" | "lunch" | "dinner" | "food";
  times: string;
  startDate: string;
};

export const EMPTY_FORM: MedForm = {
  name: "",
  strengthValue: "",
  strengthUnit: "mg",
  doseValue: "",
  doseUnit: "tablet",
  frequency: "",
  weekday: "",
  mealRelation: "",
  meal: "",
  times: "",
  startDate: "",
};

const num = (s: string) => (/^\d+(\.\d+)?$/.test(s.trim()) ? Number(s.trim()) : null);

function values(f: MedForm): Record<MedField, unknown> {
  const qty = (v: string, unit: string) => {
    const n = num(v);
    return n !== null && n > 0 && unit.trim() ? { value: n, unit: unit.trim(), raw: `${v.trim()} ${unit.trim()}` } : null;
  };
  const times = f.times
    .split(/[,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  return {
    name: f.name.trim() || null,
    strength: qty(f.strengthValue, f.strengthUnit),
    dose: qty(f.doseValue, f.doseUnit),
    frequency: f.frequency || null,
    weekday: f.weekday || null,
    mealTiming: f.mealRelation && f.meal ? { relation: f.mealRelation, meal: f.meal } : null,
    explicitTimes: times.length ? times : null,
    startDate: f.startDate || null,
  };
}

// Manual entry: every value is a user edit; evidence links it to the transcript.
export function buildProposal(id: string, f: MedForm, evidence: Partial<Record<MedField, Evidence>>) {
  const v = values(f);
  const fields = Object.fromEntries(
    MED_FIELDS.map((k) => [
      k,
      v[k] === null
        ? { status: "missing", origin: "user_edit", evidence: null, value: null }
        : { status: "present", origin: "user_edit", evidence: evidence[k] ?? null, value: v[k] },
    ]),
  );
  return MedicationProposal.safeParse({ id, kind: "medication", uncertainty: [], ...fields });
}

// UTF-16 selection offsets within one segment -> code-point Evidence (trimmed).
export function evidenceFromSelection(text: string, start: number, end: number, segmentId: string, revision: number): Evidence | null {
  let a = Math.min(start, end);
  let b = Math.max(start, end);
  while (a < b && /\s/.test(text[a])) a++;
  while (b > a && /\s/.test(text[b - 1])) b--;
  if (a >= b) return null;
  const quote = text.slice(a, b);
  if (quote.length > 1000) return null;
  const startChar = Array.from(text.slice(0, a)).length;
  return { segmentId, revision, startChar, endChar: startChar + Array.from(quote).length, quote };
}

// Carries evidence to a newer revision only when its paragraph text is unchanged
// (for example after labeling speakers); otherwise the user must select it again.
export function rebaseEvidence<K extends string>(
  ev: Partial<Record<K, Evidence>>,
  t: TranscriptRevision,
): Partial<Record<K, Evidence>> {
  const out: Partial<Record<K, Evidence>> = {};
  for (const [k, e] of Object.entries(ev) as [K, Evidence][]) {
    if (e.revision === t.revision) out[k] = e;
    else {
      const seg = t.segments.find((s) => s.id === e.segmentId);
      if (seg && Array.from(seg.text).slice(e.startChar, e.endChar).join("") === e.quote) out[k] = { ...e, revision: t.revision };
    }
  }
  return out;
}

export type Verification = { method: Method; verifiedAt: string; attestedFields: string[] };

export function candidateRecord<P extends Proposal>(
  t: TranscriptRevision,
  p: P,
  version: number,
  verification: Verification | null,
) {
  const segs = new Map(t.segments.map((s) => [s.id, s]));
  const evSegs = proposalEvidence(p).map((e) => segs.get(e.segmentId));
  const doctor = evSegs.length > 0 && evSegs.every((s) => s?.speaker === "doctor" && s.attributionSource === "user_labeled");
  return {
    profileId: t.profileId,
    consultationId: t.consultationId,
    version,
    state: verification ? ("verified" as const) : ("needs_review" as const),
    attribution: doctor ? ("doctor" as const) : ("unknown" as const),
    attributionSource: doctor ? ("user_labeled" as const) : ("none" as const),
    proposal: p,
    verification,
  };
}

// Reasons the user cannot verify yet, in plain language. Empty list = ready.
export function blockers(t: TranscriptRevision, p: MedicationProposal, v: Verification | null): string[] {
  const out: string[] = [];
  for (const k of MED_FIELDS)
    if (p[k].status === "present" && !p[k].evidence) out.push(`${FIELD_LABELS[k]}: select the words in the transcript that say this.`);
  const rec = candidateRecord(t, p, 1, v);
  if (rec.attribution !== "doctor")
    out.push("Label the paragraphs you selected as Doctor in the transcript. Only the clinician's instructions can be verified.");
  if (out.length || !v) return out;
  const r = CandidateRecord.safeParse(rec);
  if (!r.success) return [explain(r.error.issues[0]?.message ?? "")];
  const review = ConsultationReview.safeParse({ consultationId: t.consultationId, profileId: t.profileId, transcript: t, candidates: [rec] });
  if (!review.success) return [explain(review.error.issues[0]?.message ?? "")];
  return [];
}

const EXPLAIN: [RegExp, string][] = [
  [/individually attested/, "Check every field, including the ones marked Not specified."],
  [/missing critical field/, "Medicine name, dose and frequency are required. A weekly medicine also needs the day."],
  [/twice daily needs explicit slots/, "Twice daily needs the two clock times from the prescription."],
  [/explicit times must match/, "The number of clock times must match the frequency (1 for daily or weekly, 2 for twice daily)."],
  [/timing is required/, "Add the timing with meals or the clock time from the prescription."],
  [/ambiguous/, "A field is ambiguous. Correct it before verifying."],
  [/unsupported/, "This schedule is not supported. Keep it pending and ask the clinician."],
  [/clinician-labeled|attributed to the clinician/, "Only text labeled as the Doctor can support a verified instruction."],
  [/quote does not match|different transcript revision|unknown segment/, "The selected text no longer matches the transcript. Select it again."],
  [/current transcript revision/, "The transcript changed after this was selected. Select the words again."],
  [/version is stale/, "This version is out of date. Nothing was changed."],
  [/not the active profile/, "The active profile changed. Nothing was saved."],
];

export function explain(msg: string): string {
  return EXPLAIN.find(([re]) => re.test(msg))?.[1] ?? "This medication can't be verified yet. Check each field.";
}
