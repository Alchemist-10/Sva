"use client";

import type { Evidence, TranscriptRevision } from "@sva/contracts";
import { useState } from "react";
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
import { ReadAloudButton } from "./ReadAloud";
import { selectionIn } from "./selection";

type Props = { transcript: TranscriptRevision; retained: boolean; lang: string; consultationAt: string; hidden?: boolean };

export function MedicationReceipt({ transcript, retained, lang, consultationAt, hidden = false }: Props) {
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
  // Version stored for this candidate once applied; a correction saves the next version.
  const [applied, setApplied] = useState<number | null>(null);
  const [correcting, setCorrecting] = useState(false);
  // Suggestions from the transcript (#13): values and evidence only, never a method or checks.
  const [found, setFound] = useState<Checked | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const canSuggest = useCapability().extraction;
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [filled, setFilled] = useState<Suggestion | null>(null);

  // Any change to values or evidence invalidates earlier field checks.
  const change = (patch: Partial<MedForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setAttested(new Set());
    setResult(null);
  };
  const link = (k: MedField) => {
    const e = selectionIn(transcript);
    if (!e) return setHint("Select words inside one paragraph of the transcript above, then press the button again.");
    setHint(null);
    setEvidence((ev) => ({ ...ev, [k]: e }));
    setAttested(new Set());
    setResult(null);
  };
  const unlink = (k: MedField) => {
    setEvidence((ev) => Object.fromEntries(Object.entries(ev).filter(([f]) => f !== k)));
    setAttested(new Set());
  };

  const fill = (sug: Suggestion) => {
    setForm(sug.form);
    setEvidence(sug.evidence);
    setMethod("");
    setAttested(new Set());
    setResult(null);
    setFilled(sug);
  };
  const suggest = async () => {
    const s = session;
    setSuggesting(true);
    setSuggestError(null);
    try {
      const r = await manager.guard(
        s,
        suggestMedications(transcript, {
          sessionId: crypto.randomUUID(),
          consultationAt,
          timezone: active?.timezone ?? "Asia/Kolkata",
          signal: s.signal,
        }),
      );
      setFound(r);
      if (r.suggestions[0]) fill(r.suggestions[0]);
    } catch (e) {
      if (!manager.isCurrent(s)) return;
      setFound(null);
      setSuggestError(e instanceof ExtractUnavailable ? e.message : "Suggestions are unavailable right now.");
    } finally {
      if (manager.isCurrent(s)) setSuggesting(false);
    }
  };

  const linked = rebaseEvidence(evidence, transcript);
  const parsed = buildProposal(id, form, linked);
  const proposal = parsed.success ? parsed.data : null;
  const verification = method && attested.size === MED_FIELDS.length ? { method, verifiedAt: new Date().toISOString(), attestedFields: [...attested] } : null;
  const problems = proposal ? blockers(transcript, proposal, verification) : ["Check the values: numbers must be positive, times like 08:00."];
  const ready = !!proposal && !!verification && problems.length === 0;
  const segs = new Map(transcript.segments.map((s) => [s.id, s]));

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

  return (
    <section className="section receipt" aria-labelledby="med-heading" hidden={hidden}>
      <h3 id="med-heading" className="section-heading">
        Add a medication from this transcript
      </h3>
      <p className="hint">
        Type what the doctor said. For each value, select the exact words in the transcript above and press Use selected words.
        Nothing is added to the care plan until you verify it.
      </p>
      <div className="actions">
        <button type="button" className="button" disabled={suggesting || !canSuggest || (applied !== null && !correcting)} onClick={() => void suggest()}>
          {suggesting ? "Reading the transcript" : "Suggest from transcript"}
        </button>
        <span className="hint">{canSuggest ? "Suggestions understand English phrases only." : "Suggestions need the local voice service, which is not available right now."} You can always select the words yourself.</span>
      </div>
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
            <p className="hint">No medication instruction was found. Select the words in the transcript yourself.</p>
          ) : (
            <p className="notice">Suggested from the transcript. Check every field.</p>
          )}
          {found.suggestions.length > 1 && (
            <div className="actions">
              {found.suggestions.map((sug, i) => (
                <button key={sug.id} type="button" className="button" aria-pressed={filled?.id === sug.id} onClick={() => fill(sug)}>
                  Use suggestion {i + 1}: {sug.form.name || "name not heard"}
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
                  {FIELD_LABELS[a.field]} is unclear in the transcript (
                  <q lang={lang}>{a.quote}</q>). It was left empty. Check the prescription.
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="form">
        <div className="field">
          <label className="field-label" htmlFor="med-name">Medicine name</label>
          <input id="med-name" className="input" value={form.name} onChange={(e) => change({ name: e.target.value })} />
          {evidenceRow("name")}
        </div>
        <div className="field">
          <span className="field-label" id="med-strength">Strength</span>
          <div className="inline">
            <input aria-labelledby="med-strength" aria-label="Strength amount" className="input input-num" inputMode="decimal" value={form.strengthValue} onChange={(e) => change({ strengthValue: e.target.value })} />
            <input aria-label="Strength unit" className="input input-unit" placeholder="unit" value={form.strengthUnit} onChange={(e) => change({ strengthUnit: e.target.value })} />
          </div>
          {evidenceRow("strength")}
        </div>
        <div className="field">
          <span className="field-label" id="med-dose">Dose</span>
          <div className="inline">
            <input aria-label="Dose amount" className="input input-num" inputMode="decimal" value={form.doseValue} onChange={(e) => change({ doseValue: e.target.value })} />
            <input aria-label="Dose unit" className="input input-unit" placeholder="unit" value={form.doseUnit} onChange={(e) => change({ doseUnit: e.target.value })} />
          </div>
          {evidenceRow("dose")}
        </div>
        <div className="field">
          <label className="field-label" htmlFor="med-freq">Frequency</label>
          <select id="med-freq" className="select" value={form.frequency} onChange={(e) => change({ frequency: e.target.value as MedForm["frequency"] })}>
            <option value="">Not specified</option>
            <option value="daily">Daily</option>
            <option value="twice_daily">Twice daily</option>
            <option value="weekly">Weekly</option>
          </select>
          {evidenceRow("frequency")}
        </div>
        {form.frequency === "weekly" && (
          <div className="field">
            <label className="field-label" htmlFor="med-day">Day of the week</label>
            <select id="med-day" className="select" value={form.weekday} onChange={(e) => change({ weekday: e.target.value as MedForm["weekday"] })}>
              <option value="">Not specified</option>
              {(["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const).map((d) => (
                <option key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</option>
              ))}
            </select>
            {evidenceRow("weekday")}
          </div>
        )}
        <div className="field">
          <span className="field-label">Timing with meals</span>
          <div className="inline">
            <select aria-label="Before, after or with" className="select" value={form.mealRelation} onChange={(e) => change({ mealRelation: e.target.value as MedForm["mealRelation"] })}>
              <option value="">Not specified</option>
              <option value="before">Before</option>
              <option value="after">After</option>
              <option value="with">With</option>
            </select>
            <select aria-label="Meal" className="select" value={form.meal} onChange={(e) => change({ meal: e.target.value as MedForm["meal"] })}>
              <option value="">Meal</option>
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
              <option value="food">Food</option>
            </select>
          </div>
          {evidenceRow("mealTiming")}
        </div>
        <div className="field">
          <label className="field-label" htmlFor="med-times">Clock times (only if the prescription gives them)</label>
          <input id="med-times" className="input" placeholder="08:00, 20:00" value={form.times} onChange={(e) => change({ times: e.target.value })} />
          {evidenceRow("explicitTimes")}
        </div>
        <div className="field">
          <label className="field-label" htmlFor="med-start">Start date (if stated)</label>
          <input id="med-start" type="date" className="input" value={form.startDate} onChange={(e) => change({ startDate: e.target.value })} />
          {evidenceRow("startDate")}
        </div>
      </div>
      {hint && <p className="hint" role="alert">{hint}</p>}

      {proposal && (
        <div className="receipt-card" aria-labelledby="receipt-heading">
          <h3 id="receipt-heading" className="section-heading">Care Receipt</h3>
          <p className="row-meta">
            Medication · <span className="state state-pending">Needs verification</span>
          </p>
          <dl className="receipt-fields">
            {MED_FIELDS.map((k) => {
              const v = fieldValue(proposal, k);
              const e = proposal[k].evidence;
              return (
                <div key={k} className="receipt-field">
                  <dt>{FIELD_LABELS[k]}</dt>
                  <dd>
                    {v ?? <span className="muted">Not specified</span>}
                    {e && (
                      <blockquote className="evidence" lang={lang}>
                        “{e.quote}”
                        <footer className="row-meta">
                          Revision {e.revision} · {speakerLabel(segs.get(e.segmentId)!)}
                        </footer>
                      </blockquote>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <ReadAloudButton proposal={proposal} revision={transcript.revision} locale={transcript.locale} guard={(s, w) => manager.guard(s, w)} />

          <fieldset className="field">
            <legend className="field-label">How did you verify it?</legend>
            <label className="choice">
              <input type="radio" name="method" checked={method === "prescription_checked"} onChange={() => { setMethod("prescription_checked"); setResult(null); }} /> I checked it against the written prescription
            </label>
            <label className="choice">
              <input type="radio" name="method" checked={method === "clinician_confirmed"} onChange={() => { setMethod("clinician_confirmed"); setResult(null); }} /> The clinician confirmed it with me
            </label>
          </fieldset>
          <fieldset className="field">
            <legend className="field-label">Check each field</legend>
            {MED_FIELDS.map((k) => (
              <label key={k} className="choice">
                <input
                  type="checkbox"
                  checked={attested.has(k)}
                  onChange={(e) => {
                    const next = new Set(attested);
                    if (e.target.checked) next.add(k);
                    else next.delete(k);
                    setAttested(next);
                    setResult(null);
                  }}
                />{" "}
                {FIELD_LABELS[k]}: {fieldValue(proposal, k) ?? "Not specified"}
              </label>
            ))}
          </fieldset>
        </div>
      )}

      {problems.length > 0 && (
        <ul className="problems" aria-live="polite">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {!verification && proposal && problems.length === 0 && (
        <p className="hint">Choose how you verified it and check every field.</p>
      )}
      {correcting && applied && (
        <p className="notice">
          This corrects an applied medication. Saving creates version {applied + 1} and retires version {applied}. Check every field again.
        </p>
      )}
      <div className="actions">
        <button type="button" className="button button-primary" disabled={!ready || busy || (applied !== null && !correcting)} onClick={() => void apply()}>
          {correcting && applied ? `Save correction as version ${applied + 1}` : <>Add to {active?.displayName ?? "this profile"}&apos;s care plan</>}
        </button>
        {applied !== null && !correcting && (
          <button type="button" className="button" disabled={busy} onClick={startCorrection}>
            Correct this medication
          </button>
        )}
      </div>
      {result && <p className="notice" role="status">{result}</p>}
    </section>
  );
}
