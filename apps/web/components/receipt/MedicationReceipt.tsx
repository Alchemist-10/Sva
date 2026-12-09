"use client";

import type { Evidence, TranscriptRevision } from "@sva/contracts";
import { ArrowRight, CalendarDays, Check, ChevronDown, Clock, FileText, PencilLine, Pill, Wand } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type Checked, ExtractUnavailable, type Suggestion, suggestMedications } from "@/lib/consultation/extract";
import { ApplyRejected } from "@/lib/db/plans";
import { fieldValue } from "@/lib/plan/format";
import { StaleSessionError } from "@/lib/session/session";
import { useCapability } from "@/lib/status/useCapability";
import {
  blockers,
  buildProposal,
  candidateRecord,
  EMPTY_FORM,
  rebaseEvidence,
  explain,
  FIELD_LABELS,
  type MedField,
  MED_FIELDS,
  type MedForm,
  type Method,
} from "@/lib/plan/medication";
import { speakerLabel } from "../consultation/labels";
import { useProfiles, useSession } from "../ProfileProvider";
import { AyuAvatar } from "../ayu/AyuAvatar";
import { IconInput } from "../ui/Sheet";
import { ReadAloudButton } from "./ReadAloud";
import { selectionIn } from "./selection";

type Props = {
  transcript: TranscriptRevision;
  retained: boolean;
  lang: string;
  consultationAt: string;
  hidden?: boolean;
  overview: boolean;
  onReview: () => void;
  onShowTranscript: () => void;
  onPendingChange: (revision: number, pending: boolean) => void;
};

function MedicationChoices<V extends string>({ label, current, onChange, options }: {
  label: string;
  current: V;
  onChange: (value: V) => void;
  options: [V, string][];
}) {
  return (
    <div className="chip-row" role="radiogroup" aria-label={label}>
      {options.map(([value, text]) => (
        <button key={value || "none"} type="button" role="radio" aria-checked={current === value} className="chip" onClick={() => onChange(value)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function MedicationReceipt({ transcript, retained, lang, consultationAt, hidden = false, overview, onReview, onShowTranscript, onPendingChange }: Props) {
  const { active, plans, session: manager } = useProfiles();
  const session = useSession();
  const [id] = useState(() => crypto.randomUUID());
  const [form, setForm] = useState<MedForm>(EMPTY_FORM);
  const [evidence, setEvidence] = useState<Partial<Record<MedField, Evidence>>>({});
  const [method, setMethod] = useState<Method | "">("");
  const [checks, setChecks] = useState<{ revision: number; fields: Set<MedField> }>({ revision: 0, fields: new Set() });
  // Field checks belong to one transcript revision; a new revision clears them.
  const attested = checks.revision === transcript.revision ? checks.fields : new Set<MedField>();
  const setAttested = (fields: Set<MedField>) => setChecks({ revision: transcript.revision, fields });
  const [hint, setHint] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingFields, setEditingFields] = useState(false);
  // Version stored for this candidate once applied; a correction saves the next version.
  const [applied, setApplied] = useState<number | null>(null);
  const [correcting, setCorrecting] = useState(false);
  // Suggestions from the transcript (#13): values and evidence only, never a method or checks.
  const [extracted, setExtracted] = useState<{ revision: number; result: Checked } | null>(null);
  const found = extracted?.revision === transcript.revision ? extracted.result : null;
  const [suggesting, setSuggesting] = useState(false);
  const canSuggest = useCapability().extraction;
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [filled, setFilled] = useState<Suggestion | null>(null);
  const edits = useRef(0);
  const reviewedRevision = useRef<number | null>(null);
  const suggestionRequest = useRef<AbortController | null>(null);
  const prefilled = useRef(false);

  // Any change to values or evidence invalidates earlier field checks.
  const change = (patch: Partial<MedForm>) => {
    edits.current++;
    setForm((f) => ({ ...f, ...patch }));
    setAttested(new Set());
    setResult(null);
  };
  const link = (k: MedField) => {
    const e = selectionIn(transcript);
    if (!e) return setHint("Select words inside one paragraph of the transcript above, then press the button again.");
    setHint(null);
    edits.current++;
    setEvidence((ev) => ({ ...ev, [k]: e }));
    setAttested(new Set());
    setResult(null);
  };
  const unlink = (k: MedField) => {
    edits.current++;
    setEvidence((ev) => Object.fromEntries(Object.entries(ev).filter(([f]) => f !== k)));
    setAttested(new Set());
  };

  const fill = (sug: Suggestion | null) => {
    setForm(sug?.form ?? EMPTY_FORM);
    setEvidence(sug?.evidence ?? {});
    setMethod("");
    setAttested(new Set());
    setResult(null);
    setFilled(sug);
  };
  const suggest = async (automatic: boolean) => {
    if (automatic && (edits.current || applied !== null || reviewedRevision.current === transcript.revision
      || (suggestionRequest.current && !suggestionRequest.current.signal.aborted))) return;
    const previousEdits = edits.current;
    const s = session;
    const controller = new AbortController();
    suggestionRequest.current?.abort();
    suggestionRequest.current = controller;
    const signal = AbortSignal.any([s.signal, controller.signal]);
    setSuggesting(true);
    setSuggestError(null);
    try {
      const r = await manager.guard(
        s,
        suggestMedications(transcript, {
          sessionId: crypto.randomUUID(),
          consultationAt,
          timezone: active?.timezone ?? "Asia/Kolkata",
          signal,
        }),
      );
      if (signal.aborted) return;
      reviewedRevision.current = transcript.revision;
      setExtracted({ revision: transcript.revision, result: r });
      if (edits.current !== previousEdits) return;
      if (r.suggestions.length === 1) {
        fill(r.suggestions[0]);
        prefilled.current = true;
      } else if (prefilled.current && !edits.current) {
        fill(null);
        prefilled.current = false;
      }
    } catch (e) {
      if (signal.aborted || !manager.isCurrent(s)) return;
      setExtracted(null);
      setSuggestError(e instanceof ExtractUnavailable ? e.message : "Suggestions are unavailable right now.");
    } finally {
      if (suggestionRequest.current === controller) {
        suggestionRequest.current = null;
        if (manager.isCurrent(s)) setSuggesting(false);
      }
    }
  };
  const prefillFromTranscript = useEffectEvent(() => { void suggest(true); });

  useEffect(() => {
    if (!canSuggest || hidden) return;
    const start = setTimeout(() => prefillFromTranscript(), 0);
    return () => clearTimeout(start);
  }, [canSuggest, hidden, transcript.revision, session]);

  useEffect(() => () => suggestionRequest.current?.abort(), [transcript.revision, session]);

  const linked = rebaseEvidence(evidence, transcript);
  const parsed = buildProposal(id, form, linked);
  const proposal = parsed.success ? parsed.data : null;
  const verification = method && attested.size === MED_FIELDS.length ? { method, verifiedAt: new Date().toISOString(), attestedFields: [...attested] } : null;
  const problems = proposal ? blockers(transcript, proposal, verification) : ["Check the values: numbers must be positive, times like 08:00."];
  const ready = !!proposal && !!verification && problems.length === 0;
  const verified = ready || (applied !== null && !correcting);
  const segs = new Map(transcript.segments.map((s) => [s.id, s]));
  const pending = !!found?.suggestions.length && (applied === null || correcting);
  useEffect(() => onPendingChange(transcript.revision, pending), [onPendingChange, transcript.revision, pending]);

  // A correction needs a new method and a new check of every field.
  const startCorrection = () => {
    setCorrecting(true);
    setMethod("");
    setAttested(new Set());
    setResult(null);
  };

  const apply = async () => {
    if (!proposal || !verification || !plans || !active) return;
    setBusy(true);
    try {
      const prev = correcting ? applied : null;
      const version = prev ? prev + 1 : 1;
      const r = await manager.commit(session, (pid) => {
        const input = {
          activeProfileId: pid,
          record: candidateRecord(transcript, proposal, version, verification),
          transcript: retained ? null : transcript,
        };
        return prev ? plans.correctMedication(input) : plans.applyMedication(input);
      });
      if (!r.created) setResult("Already in the care plan. Nothing was added twice.");
      else if (prev) setResult(`Version ${version} is now active. Version ${prev} is kept in history.`);
      else setResult(`1 medication added to ${active.displayName}'s care plan.`);
      setApplied(version);
      setCorrecting(false);
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      setResult(e instanceof ApplyRejected ? explain(e.reason) : "Couldn't save. Nothing was added.");
    } finally {
      setBusy(false);
    }
  };

  const evidenceRow = (k: MedField) => {
    const e = linked[k];
    return (
      <div className="evidence-row">
        <button type="button" className="button" onClick={() => link(k)} aria-label={`Use selected words for ${FIELD_LABELS[k]}`}>
          Use selected words
        </button>
        {e && (
          <>
            <q className="evidence-quote" lang={lang}>
              {e.quote}
            </q>
            <button type="button" className="link-button" onClick={() => unlink(k)} aria-label={`Remove words for ${FIELD_LABELS[k]}`}>
              Remove
            </button>
          </>
        )}
      </div>
    );
  };


  const missing = [
    !form.name.trim() && "medicine name",
    (!form.doseValue.trim() || !form.doseUnit.trim()) && "dose",
    !form.frequency && "frequency",
    form.frequency === "weekly" && !form.weekday && "day of the week",
    !form.times.trim() && (!form.mealRelation || !form.meal) && "timing",
  ].filter(Boolean);

  if (overview) {
    const count = found?.suggestions.length ?? 0;
    return (
      <section className="visit-medicine-summary" aria-labelledby="med-summary-heading" hidden={hidden}>
        <h3 id="med-summary-heading" className="visit-label">Medicine to review</h3>
        <div className="visit-medicine-row">
          <div className="visit-medicine-copy">
            <span className="visit-medicine-icon"><Pill size={19} aria-hidden="true" /></span>
            <div>
              <p className="row-title">{form.name.trim() || (count > 1 ? `${count} possible medicines` : "Medication")}</p>
              <p className="row-meta">
                {applied !== null && !correcting ? "In the care plan" : suggesting ? "Checking the transcript…" : form.name.trim()
                  ? missing.length ? `Still needed: ${missing.join(", ")}` : "Needs verification"
                  : count > 1 ? "Choose one to review" : "Review or add details from the transcript"}
              </p>
            </div>
          </div>
          <button id="visit-open-medication" type="button" className="link-button visit-secondary-action" onClick={onReview}>
            {found && !count && !form.name.trim() ? "Add medicine" : "Review medicine"} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="visit-medicine-detail receipt" aria-labelledby="visit-detail-heading" hidden={hidden}>
          {suggestError && (
            <p className="notice" role="alert">
              {suggestError} Select the words in the transcript yourself.
            </p>
          )}
          {found && (
            <div role="status">
              {found.dropped > 0 && (
                <p className="notice">
                  {found.dropped === 1 ? "1 suggestion was" : `${found.dropped} suggestions were`} left out because the quoted words do not match this revision of the transcript.
                </p>
              )}
              {found.suggestions.length === 0 ? (
                <p className="hint">No medication was found. You can enter the details and link the transcript words.</p>
              ) : (
                <p className="notice">
                  {found.suggestions.length > 1 && !filled ? "Choose a medicine to review." : "Suggested from the transcript. Check every field."}
                </p>
              )}
              {found.suggestions.length > 1 && (
                <div className="actions">
                  {found.suggestions.map((sug, i) => (
                    <button key={sug.id} type="button" className="button" aria-pressed={filled?.id === sug.id} onClick={() => {
                      edits.current++;
                      fill(sug);
                    }}>
                      {sug.form.name || `Unnamed medicine ${i + 1}`}
                    </button>
                  ))}
                </div>
              )}
              {found.skipped.length > 0 && (
                <p className="notice">
                  Some words in paragraph{found.skipped.length > 1 ? "s" : ""} {found.skipped.join(", ")} were not used for suggestions (not a supported
                  instruction, or text addressed to the app). Read {found.skipped.length > 1 ? "them" : "it"} yourself.
                </p>
              )}
              {filled && filled.ambiguous.length > 0 && (
                <ul className="problems">
                  {filled.ambiguous.map((a) => (
                    <li key={a.field}>
                      {FIELD_LABELS[a.field]} is unclear in the transcript (<q lang={lang}>{a.quote}</q>). It was left empty. Check the prescription.
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

      {(applied === null || correcting) && (
        <details className="visit-disclosure visit-edit-fields" open={editingFields}
          onToggle={(event) => setEditingFields(event.currentTarget.open)}>
          <summary className="visit-disclosure-summary">
            <span className="visit-icon-label"><PencilLine size={16} aria-hidden="true" /> Edit medicine details</span>
            <ChevronDown size={17} aria-hidden="true" />
          </summary>
          <div className="visit-disclosure-body">
          <p className="hint">Enter missing details and link the exact words in the transcript.</p>
          <div className="actions">
            <button type="button" className="button button-glass" disabled={suggesting || !canSuggest || (applied !== null && !correcting)} onClick={() => void suggest(false)}>
              <Wand size={16} strokeWidth={1.75} aria-hidden="true" />
              {suggesting ? "Reading the transcript" : "Suggest from transcript"}
            </button>
            <button type="button" className="button button-ghost" onClick={onShowTranscript}>
              <FileText size={16} aria-hidden="true" /> Open transcript
            </button>
          </div>
          <div className="form">
            <div className="field">
              <label className="field-label" htmlFor="med-name">
                Medicine name, exactly as said
              </label>
              <IconInput icon={<Pill size={18} strokeWidth={1.75} />}>
                <input id="med-name" className="input" placeholder="Metformin" value={form.name} onChange={(e) => change({ name: e.target.value })} />
              </IconInput>
              {evidenceRow("name")}
            </div>
            <div className="field-pair">
              <div className="field">
                <span className="field-label" id="med-strength">
                  Strength
                </span>
                <div className="unit-input">
                  <input aria-label="Strength amount" className="input" inputMode="decimal" placeholder="500" value={form.strengthValue} onChange={(e) => change({ strengthValue: e.target.value })} />
                  <input aria-label="Strength unit" className="input" placeholder="mg" value={form.strengthUnit} onChange={(e) => change({ strengthUnit: e.target.value })} />
                </div>
                {evidenceRow("strength")}
              </div>
              <div className="field">
                <span className="field-label" id="med-dose">
                  Dose each time
                </span>
                <div className="unit-input">
                  <input aria-label="Dose amount" className="input" inputMode="decimal" placeholder="1" value={form.doseValue} onChange={(e) => change({ doseValue: e.target.value })} />
                  <input aria-label="Dose unit" className="input" placeholder="tablet" value={form.doseUnit} onChange={(e) => change({ doseUnit: e.target.value })} />
                </div>
                {evidenceRow("dose")}
              </div>
            </div>
          </div>
          <div className="form">
            <div className="field">
              <span className="field-label">How often</span>
              <MedicationChoices<MedForm["frequency"]> label="How often" current={form.frequency} onChange={(value) => change({ frequency: value })} options={[
                ["", "Not said"],
                ["daily", "Daily"],
                ["twice_daily", "Twice daily"],
                ["weekly", "Weekly"],
              ]} />
              {evidenceRow("frequency")}
            </div>
            {form.frequency === "weekly" && (
              <div className="field">
                <span className="field-label">Day of the week</span>
                <MedicationChoices<MedForm["weekday"]> label="Day of the week" current={form.weekday} onChange={(value) => change({ weekday: value })} options={[
                  ["", "Not said"],
                  ...(["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const).map((d) => [d, d[0].toUpperCase() + d.slice(1)] as [MedForm["weekday"], string]),
                ]} />
                {evidenceRow("weekday")}
              </div>
            )}
            <div className="field">
              <span className="field-label">With meals</span>
              <MedicationChoices<MedForm["mealRelation"]> label="Before, after or with" current={form.mealRelation} onChange={(value) => change({ mealRelation: value })} options={[
                ["", "Not said"],
                ["before", "Before"],
                ["after", "After"],
                ["with", "With"],
              ]} />
              {form.mealRelation &&
                <MedicationChoices<MedForm["meal"]> label="Meal" current={form.meal} onChange={(value) => change({ meal: value })} options={[
                  ["breakfast", "Breakfast"],
                  ["lunch", "Lunch"],
                  ["dinner", "Dinner"],
                  ["food", "Food"],
                ]} />}
              {evidenceRow("mealTiming")}
            </div>
            <div className="field-pair">
              <div className="field">
                <label className="field-label" htmlFor="med-times">
                  Clock times, if given
                </label>
                <IconInput icon={<Clock size={18} strokeWidth={1.75} />}>
                  <input id="med-times" className="input" placeholder="08:00, 20:00" value={form.times} onChange={(e) => change({ times: e.target.value })} />
                </IconInput>
                {evidenceRow("explicitTimes")}
              </div>
              <div className="field">
                <label className="field-label" htmlFor="med-start">
                  Start date, if given
                </label>
                <IconInput icon={<CalendarDays size={18} strokeWidth={1.75} />}>
                  <input id="med-start" type="date" className="input" value={form.startDate} onChange={(e) => change({ startDate: e.target.value })} />
                </IconInput>
                {evidenceRow("startDate")}
              </div>
            </div>
          </div>

            {hint && <p className="hint" role="alert">{hint}</p>}
          </div>
        </details>
      )}
      {proposal && (
        <>
          {applied !== null && !correcting && (
            <div className="applied-banner" role="status">
              <AyuAvatar state="happy" size={64} />
              <span>
                <span className="row-title">In {active?.displayName ?? "this profile"}&apos;s care plan</span>
                <span className="row-meta">It now appears on Today and in Medicines.</span>
              </span>
            </div>
          )}
          <div className={verified ? "visit-verification visit-verified" : "visit-verification"} aria-labelledby="receipt-heading">
            <div className="card-head">
              <h3 id="receipt-heading" className="section-heading">
                Check each field
              </h3>
              <span className={verified ? "state state-ready" : "state state-pending"}>
                {applied !== null && !correcting ? `In the care plan · version ${applied}` : ready ? "Verified · Ready to save" : "Needs verification"}
              </span>
            </div>
            <p className="hint">Tick each value only after you match it to the prescription or the clinician confirms it.</p>
            <ReadAloudButton proposal={proposal} revision={transcript.revision} locale={transcript.locale} guard={(s, w) => manager.guard(s, w)} />
            <ul className="verify-list visit-verify-list" aria-label="Check each field">
              {MED_FIELDS.map((k) => {
                const v = fieldValue(proposal, k);
                const e = proposal[k].evidence;
                const on = attested.has(k);
                return (
                  <li key={k}>
                    <label className={on ? "verify-item verify-on" : "verify-item"}>
                      <input
                        type="checkbox"
                        className="check"
                        checked={on}
                        disabled={applied !== null && !correcting}
                        onChange={(ev) => {
                          const next = new Set(attested);
                          if (ev.target.checked) next.add(k);
                          else next.delete(k);
                          setAttested(next);
                          setResult(null);
                        }}
                      />
                      <span className="verify-text">
                        <span className="row-meta">{FIELD_LABELS[k]}</span>
                        <span className="row-title">{v ?? <span className="muted">Not stated</span>}</span>
                        {e && (
                          <span className="evidence" lang={lang}>
                            “{e.quote}”
                            <span className="row-meta">
                              {" "}
                              Revision {e.revision} · {speakerLabel(segs.get(e.segmentId)!)}
                              {segs.get(e.segmentId)?.speaker === "unknown" && <span className="visit-attribution">Confirm who said this before saving</span>}
                            </span>
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <fieldset className="field" disabled={applied !== null && !correcting}>
              <legend className="field-label">How did you verify it?</legend>
              <MedicationChoices<Method | ""> label="How did you verify it?" current={method} onChange={(value) => {
                setMethod(value);
                setResult(null);
              }} options={[
                ["prescription_checked", "Checked against the written prescription"],
                ["clinician_confirmed", "The clinician confirmed it with me"],
              ]} />
            </fieldset>
          </div>


        </>
      )}
      <div className="visit-medicine-footer">
          {missing.length > 0 && (applied === null || correcting) && (
            <p className="visit-missing">Still needed: {missing.join(", ")}.</p>
          )}
          {problems.length > 0 && (applied === null || correcting) && (
            <ul className="problems" aria-live="polite">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {proposal && !verification && (applied === null || correcting) && (
            <p className="hint">Confirm each field and choose how you verified it before adding this medicine.</p>
          )}
          {correcting && applied && (
            <p className="notice">
              This corrects an applied medication. Saving creates version {applied + 1} and retires version {applied}. Check every field again.
            </p>
          )}
          <div className="actions">
            {(applied === null || correcting) && (
              <button type="button" className="button button-primary button-large" disabled={!ready || busy} onClick={() => void apply()}>
                <Check size={18} strokeWidth={2} aria-hidden="true" />
                {correcting && applied ? `Save correction as version ${applied + 1}` : <>Add to {active?.displayName ?? "this profile"}&apos;s care plan</>}
              </button>
            )}
            {applied !== null && !correcting && (
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => {
                  startCorrection();
                  setEditingFields(true);
                }}
              >
                <PencilLine size={18} strokeWidth={1.75} aria-hidden="true" />
                Correct this medication
              </button>
            )}
          </div>
          {result && (
            <p className="notice" role="status">
              {result}
            </p>
          )}

      </div>
    </section>
  );
}
