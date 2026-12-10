// Suggestions for the medication form from POST /api/extract (#13). The reply is
// untrusted: it is validated against the contract, and a candidate whose evidence
// does not match the exact current revision text is dropped. A suggestion only
// fills form values and their evidence; it never carries a method, checks or state.
import { type Evidence, evidenceProblem, ExtractRequest, ExtractResponse, QuestionMatchesRequest, QuestionMatchesResponse, proposalEvidence, type TranscriptRevision } from "@sva/contracts";
import type { z } from "zod";
import { localDateIn } from "@/lib/plan/dates";
import { emptyFuForm, type FollowUpProposal, type FuField, type FuForm } from "@/lib/plan/followup";
import { EMPTY_FORM, type MedField, type MedForm, type MedicationProposal } from "@/lib/plan/medication";
import { apiUrl } from "@/lib/platform/api";

export type Suggestion = {
  id: string;
  form: MedForm;
  evidence: Partial<Record<MedField, Evidence>>;
  ambiguous: { field: MedField; quote: string }[];
};
// skipped: 1-based paragraph numbers with words the rules did not use (UNSUPPORTED_PHRASE), e.g. text addressed to the app.
export type Checked = { suggestions: Suggestion[]; dropped: number; skipped: number[] };
// Follow-up suggestions (#72) fill the calendar-date form: the extractor already counted from the consultation date.
export type FuSuggestion = { id: string; form: FuForm; evidence: Partial<Record<FuField, Evidence>>; ambiguous: { field: FuField; quote: string }[] };
export type FuChecked = { suggestions: FuSuggestion[]; dropped: number; skipped: number[] };

export class ExtractUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractUnavailable";
  }
}

// English and native-script Malayalam/Hindi rules run whatever the locale tag says; romanized code-mix follows the tag.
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
  // A suggestion shows only what the transcript said: no default unit next to an empty amount.
  if (!p.strength.value) form.strengthUnit = "";
  if (!p.dose.value) form.doseUnit = "";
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

export function prefillFollowUp(p: FollowUpProposal, consultationDate: string): FuSuggestion {
  const form: FuForm = { ...emptyFuForm(consultationDate), mode: "exact" };
  const evidence: Partial<Record<FuField, Evidence>> = {};
  const ambiguous: FuSuggestion["ambiguous"] = [];
  for (const k of ["date", "time", "facility"] as const) {
    const f = p[k];
    if (f.status === "ambiguous" && f.evidence) ambiguous.push({ field: k, quote: f.evidence.quote });
    if (f.status === "present" && f.evidence) evidence[k] = f.evidence;
  }
  if (p.date.value) form.exactDate = p.date.value;
  if (p.time.value) form.time = p.time.value;
  if (p.facility.value) form.facility = p.facility.value;
  return { id: p.id, form, evidence, ambiguous };
}

// Throws if the reply breaks the contract; keeps one kind and drops candidates with stale or mismatched evidence.
function checked<K extends "medication" | "follow_up">(t: TranscriptRevision, json: unknown, kind: K) {
  const r = ExtractResponse.safeParse(json);
  if (!r.success) throw new ExtractUnavailable("The suggestion service sent an unexpected reply.");
  const texts = new Map(t.segments.map((s) => [s.id, s.text]));
  const all = r.data.candidates.filter((c): c is Extract<(typeof r.data.candidates)[number], { kind: K }> => c.kind === kind);
  const ok = all.filter((c) => r.data.revision === t.revision && proposalEvidence(c).every((e) => evidenceProblem(e, t.revision, texts) === null));
  const order = new Map(t.segments.map((s, i) => [s.id, i + 1]));
  const skipped = [...new Set(r.data.warnings.flatMap((w) => (w.code === "UNSUPPORTED_PHRASE" && w.segmentId && order.has(w.segmentId) ? [order.get(w.segmentId)!] : [])))].sort((a, b) => a - b);
  return { ok, dropped: all.length - ok.length, skipped };
}

export function checkResponse(t: TranscriptRevision, json: unknown): Checked {
  const { ok, dropped, skipped } = checked(t, json, "medication");
  return { suggestions: ok.map(prefill), dropped, skipped };
}

export function checkFollowUps(t: TranscriptRevision, json: unknown, consultationDate: string): FuChecked {
  const { ok, dropped, skipped } = checked(t, json, "follow_up");
  return { suggestions: ok.map((p) => prefillFollowUp(p, consultationDate)), dropped, skipped };
}

export type ExtractOptions = { sessionId: string; consultationAt: string; timezone: string; signal: AbortSignal };

export async function suggestMedications(t: TranscriptRevision, opts: ExtractOptions): Promise<Checked> {
  const checked = checkResponse(t, await requestExtract(t, opts));
  if (checked.suggestions.length < 2) return checked;

  // Rank only passages that already produced evidence-validated suggestions.
  // The model does not supply field values or resolve which medicine to review.
  const passages = checked.suggestions.map(({ evidence }) => {
    const source = evidence.name ?? evidence.strength;
    return t.segments.find(({ id }) => id === source?.segmentId)?.text ?? "";
  });
  if (new Set(passages).size < 2) return checked;
  const query = QuestionMatchesRequest.safeParse({
    questions: [{
      text: "Which passage gives an instruction to take a medicine with its dose and schedule?",
      candidates: passages.map((_, index) => index),
    }],
    passages,
  });
  if (!query.success) return checked;
  try {
    const response = await fetch(apiUrl("/api/question-matches"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(query.data),
      signal: AbortSignal.any([opts.signal, AbortSignal.timeout(3000)]),
    });
    if (!response.ok) return checked;
    const rank = QuestionMatchesResponse.safeParse(await response.json());
    if (!rank.success || rank.data.matches.length !== 1) return checked;
    const [index] = rank.data.matches;
    if (index === null || index <= 0 || index >= checked.suggestions.length) return checked;
    return {
      ...checked,
      suggestions: [checked.suggestions[index], ...checked.suggestions.filter((_, i) => i !== index)],
    };
  } catch {
    return checked;
  }
}

export async function suggestFollowUps(t: TranscriptRevision, opts: ExtractOptions): Promise<FuChecked> {
  return checkFollowUps(t, await requestExtract(t, opts), localDateIn(opts.consultationAt, opts.timezone));
}

export async function requestExtract(t: TranscriptRevision, opts: ExtractOptions): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/extract"), {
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
  return res.json().catch(() => null);
}
