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
import type { MessageKey } from "../i18n/messages";
import { createT, type TFunction } from "../i18n/t";

export type MedicationProposal = z.infer<typeof MedicationProposal>;
export type MedField = (typeof CRITICAL_FIELDS.medication)[number];
export const MED_FIELDS = CRITICAL_FIELDS.medication;
export type Method = "prescription_checked" | "clinician_confirmed";

const FIELD_KEYS: Record<MedField, MessageKey> = {
  name: "receipt.field.name",
  strength: "receipt.field.strength",
  dose: "receipt.field.dose",
  frequency: "receipt.field.frequencyShort",
  weekday: "receipt.field.weekday",
  mealTiming: "receipt.field.mealTiming",
  explicitTimes: "receipt.field.explicitTimes",
  startDate: "receipt.field.startDate",
};
export const fieldLabel = (k: MedField, tr: TFunction = createT("en-IN")): string => tr(FIELD_KEYS[k]);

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
export function blockers(
  t: TranscriptRevision,
  p: MedicationProposal,
  v: Verification | null,
  tr: TFunction = createT("en-IN"),
): string[] {
  const out: string[] = [];
  for (const k of MED_FIELDS)
    if (p[k].status === "present" && !p[k].evidence) out.push(tr("receipt.block.selectWords", { field: fieldLabel(k, tr) }));
  const rec = candidateRecord(t, p, 1, v);
  if (rec.attribution !== "doctor") out.push(tr("receipt.block.doctorVerify"));
  if (out.length || !v) return out;
  const r = CandidateRecord.safeParse(rec);
  if (!r.success) return [explain(r.error.issues[0]?.message ?? "", tr)];
  const review = ConsultationReview.safeParse({ consultationId: t.consultationId, profileId: t.profileId, transcript: t, candidates: [rec] });
  if (!review.success) return [explain(review.error.issues[0]?.message ?? "", tr)];
  return [];
}

const EXPLAIN: [RegExp, MessageKey][] = [
  [/individually attested/, "receipt.explain.attested"],
  [/missing critical field/, "receipt.explain.medMissing"],
  [/twice daily needs explicit slots/, "receipt.explain.twiceSlots"],
  [/explicit times must match/, "receipt.explain.timesMatch"],
  [/timing is required/, "receipt.explain.timingRequired"],
  [/ambiguous/, "receipt.explain.ambiguous"],
  [/unsupported/, "receipt.explain.unsupported"],
  [/clinician-labeled|attributed to the clinician/, "receipt.explain.doctorOnly"],
  [/quote does not match|different transcript revision|unknown segment/, "receipt.explain.staleText"],
  [/current transcript revision/, "receipt.explain.revisionChanged"],
  [/version is stale/, "receipt.explain.versionStale"],
  [/not the active profile/, "receipt.explain.profileChanged"],
];

export function explain(msg: string, tr: TFunction = createT("en-IN")): string {
  return tr(EXPLAIN.find(([re]) => re.test(msg))?.[1] ?? "receipt.explain.medFallback");
}
