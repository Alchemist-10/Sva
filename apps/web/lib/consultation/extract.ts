// Suggestions for the medication form from POST /api/extract (#13). The reply is
// untrusted: it is validated against the contract, and a candidate whose evidence
// does not match the exact current revision text is dropped. A suggestion only
// fills form values and their evidence; it never carries a method, checks or state.
import { type Evidence, evidenceProblem, ExtractRequest, ExtractResponse, proposalEvidence, type TranscriptRevision } from "@sva/contracts";
import type { z } from "zod";
import { localDateIn } from "@/lib/plan/dates";
import { EMPTY_FORM, type MedField, type MedForm, type MedicationProposal } from "@/lib/plan/medication";

export type Suggestion = {
  id: string;
  form: MedForm;
  evidence: Partial<Record<MedField, Evidence>>;
  ambiguous: { field: MedField; quote: string }[];
};
export type Checked = { suggestions: Suggestion[]; dropped: number };

export class ExtractUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractUnavailable";
  }
}

// The rules are English only and run whatever the transcript's locale tag says.
export function extractRequest(t: TranscriptRevision, sessionId: string, consultationAt: string, timezone: string): z.infer<typeof ExtractRequest> {
  return ExtractRequest.parse({
    sessionId,
    revision: t.revision,
    locale: t.locale,
    segments: t.segments,
    sessionLocalDate: localDateIn(consultationAt, timezone),
    timezone,
  });
}

export function prefill(p: MedicationProposal): Suggestion {
  const form: MedForm = { ...EMPTY_FORM };
  const evidence: Partial<Record<MedField, Evidence>> = {};
  const ambiguous: Suggestion["ambiguous"] = [];
  for (const k of ["name", "strength", "dose", "frequency", "weekday", "mealTiming", "explicitTimes", "startDate"] as const) {
    const f = p[k];
    if (f.status === "ambiguous" && f.evidence) ambiguous.push({ field: k, quote: f.evidence.quote });
    if (f.status === "present" && f.evidence) evidence[k] = f.evidence;
  }
  if (p.name.value) form.name = p.name.value;
  if (p.strength.value) Object.assign(form, { strengthValue: String(p.strength.value.value), strengthUnit: p.strength.value.unit });
  if (p.dose.value) Object.assign(form, { doseValue: String(p.dose.value.value), doseUnit: p.dose.value.unit });
  if (p.frequency.value) form.frequency = p.frequency.value;
  if (p.weekday.value) form.weekday = p.weekday.value;
  if (p.mealTiming.value) Object.assign(form, { mealRelation: p.mealTiming.value.relation, meal: p.mealTiming.value.meal });
  if (p.explicitTimes.value) form.times = p.explicitTimes.value.join(", ");
  if (p.startDate.value) form.startDate = p.startDate.value;
  return { id: p.id, form, evidence, ambiguous };
}

// Throws if the reply breaks the contract; drops candidates with stale or mismatched evidence.
export function checkResponse(t: TranscriptRevision, json: unknown): Checked {
  const r = ExtractResponse.safeParse(json);
  if (!r.success) throw new ExtractUnavailable("The suggestion service sent an unexpected reply.");
  const texts = new Map(t.segments.map((s) => [s.id, s.text]));
  const meds = r.data.candidates.filter((c): c is MedicationProposal => c.kind === "medication");
  const ok = meds.filter((c) => r.data.revision === t.revision && proposalEvidence(c).every((e) => evidenceProblem(e, t.revision, texts) === null));
  return { suggestions: ok.map(prefill), dropped: meds.length - ok.length };
}

export async function suggestMedications(
  t: TranscriptRevision,
  opts: { sessionId: string; consultationAt: string; timezone: string; signal: AbortSignal },
): Promise<Checked> {
  let res: Response;
  try {
    res = await fetch("/api/extract", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(extractRequest(t, opts.sessionId, opts.consultationAt, opts.timezone)),
      signal: opts.signal,
    });
  } catch (e) {
    if (opts.signal.aborted) throw e;
    throw new ExtractUnavailable("Suggestions are unavailable right now.");
  }
  if (!res.ok) throw new ExtractUnavailable("Suggestions are unavailable right now.");
  return checkResponse(t, await res.json().catch(() => null));
}
