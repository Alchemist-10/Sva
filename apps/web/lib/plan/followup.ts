import { CandidateRecord, ConsultationReview, CRITICAL_FIELDS, type Evidence, FollowUpProposal, type TranscriptRevision } from "@sva/contracts";
import type { z } from "zod";
import { addDays, isLocalDate } from "./dates";
import { candidateRecord, type Verification } from "./medication";

export type FollowUpProposal = z.infer<typeof FollowUpProposal>;
export type FuField = (typeof CRITICAL_FIELDS.follow_up)[number];
export const FU_FIELDS = CRITICAL_FIELDS.follow_up;

export const FU_LABELS: Record<FuField, string> = { date: "Date", time: "Time", facility: "Place" };

export type Relative = { amount: number; unit: "days" | "weeks" };

// Raw form values; empty string means "not specified".
export type FuForm = {
  mode: "relative" | "exact";
  amount: string;
  unit: Relative["unit"];
  consultationDate: string;
  exactDate: string;
  time: string;
  facility: string;
};

export const emptyFuForm = (consultationDate: string): FuForm => ({
  mode: "relative",
  amount: "",
  unit: "weeks",
  consultationDate,
  exactDate: "",
  time: "",
  facility: "",
});

export function relativeOf(f: FuForm): Relative | null {
  if (f.mode !== "relative" || !/^\d{1,3}$/.test(f.amount.trim())) return null;
  const amount = Number(f.amount.trim());
  return amount > 0 ? { amount, unit: f.unit } : null;
}

// Relative follow-ups count calendar days from the consultation date (SPEC 4.3).
export function resolveRelative(consultationDate: string, r: Relative): string {
  return addDays(consultationDate, r.unit === "weeks" ? r.amount * 7 : r.amount);
}

export function resolvedDate(f: FuForm): string | null {
  if (f.mode === "exact") return isLocalDate(f.exactDate) ? f.exactDate : null;
  const r = relativeOf(f);
  return r && isLocalDate(f.consultationDate) ? resolveRelative(f.consultationDate, r) : null;
}

export function buildFollowUp(id: string, f: FuForm, evidence: Partial<Record<FuField, Evidence>>) {
  const v: Record<FuField, string | null> = { date: resolvedDate(f), time: f.time.trim() || null, facility: f.facility.trim() || null };
  const fields = Object.fromEntries(
    FU_FIELDS.map((k) => [
      k,
      v[k] === null
        ? { status: "missing", origin: "user_edit", evidence: null, value: null }
        : { status: "present", origin: "user_edit", evidence: evidence[k] ?? null, value: v[k] },
    ]),
  );
  return FollowUpProposal.safeParse({ id, kind: "follow_up", uncertainty: [], ...fields });
}

const EXPLAIN: [RegExp, string][] = [
  [/individually attested/, "Check every field, including the ones marked Not specified."],
  [/missing critical field/, "The follow-up date is required."],
  [/ambiguous/, "A field is ambiguous. Correct it before verifying."],
  [/clinician-labeled|attributed to the clinician/, "Only text labeled as the Doctor can support a verified instruction."],
  [/quote does not match|different transcript revision|unknown segment/, "The selected text no longer matches the transcript. Select it again."],
  [/relative date/, "The date does not match the consultation date plus the stated interval. Check both."],
];

export const explainFollowUp = (msg: string) =>
  EXPLAIN.find(([re]) => re.test(msg))?.[1] ?? "This follow-up can't be confirmed yet. Check each field.";

export function followUpBlockers(t: TranscriptRevision, p: FollowUpProposal, v: Verification | null): string[] {
  const out: string[] = [];
  for (const k of FU_FIELDS)
    if (p[k].status === "present" && !p[k].evidence) out.push(`${FU_LABELS[k]}: select the words in the transcript that say this.`);
  const rec = candidateRecord(t, p, 1, v);
  if (rec.attribution !== "doctor")
    out.push("Label the paragraphs you selected as Doctor in the transcript. Only the clinician's instructions can be confirmed.");
  if (out.length || !v) return out;
  const r = CandidateRecord.safeParse(rec);
  if (!r.success) return [explainFollowUp(r.error.issues[0]?.message ?? "")];
  const review = ConsultationReview.safeParse({ consultationId: t.consultationId, profileId: t.profileId, transcript: t, candidates: [rec] });
  if (!review.success) return [explainFollowUp(review.error.issues[0]?.message ?? "")];
  return [];
}
