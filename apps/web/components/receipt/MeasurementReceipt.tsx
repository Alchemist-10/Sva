"use client";

import type { Evidence, TranscriptRevision } from "@sva/contracts";
import { useState } from "react";
import { ApplyRejected } from "@/lib/db/plans";
import {
  buildMeasurement,
  EMPTY_MS,
  explainMeasurement,
  type MeasurementProposal,
  measurementBlockers,
  MS_FIELDS,
  MS_FREQ,
  MS_LABELS,
  type MsField,
  type MsForm,
} from "@/lib/plan/measurement";
import { candidateRecord, type Method, rebaseEvidence } from "@/lib/plan/medication";
import { StaleSessionError } from "@/lib/session/session";
import { speakerLabel } from "../consultation/labels";
import { useProfiles, useSession } from "../ProfileProvider";
import { selectionIn } from "./selection";

type Props = { transcript: TranscriptRevision; retained: boolean; lang: string; hidden?: boolean };

const shown = (p: MeasurementProposal, k: MsField): string | null =>
  k === "frequency" ? p.frequency.value && MS_FREQ[p.frequency.value] : p[k].value;

export function MeasurementReceipt({ transcript, retained, lang, hidden = false }: Props) {
  const { active, plans, session: manager } = useProfiles();
  const session = useSession();
  const [id] = useState(() => crypto.randomUUID());
  const [form, setForm] = useState<MsForm>(EMPTY_MS);
  const [evidence, setEvidence] = useState<Partial<Record<MsField, Evidence>>>({});
  const [method, setMethod] = useState<Method | "">("");
  const [checks, setChecks] = useState<{ revision: number; fields: Set<MsField> }>({ revision: 0, fields: new Set() });
  // Field checks belong to one transcript revision; a new revision clears them.
  const attested = checks.revision === transcript.revision ? checks.fields : new Set<MsField>();
  const setAttested = (fields: Set<MsField>) => setChecks({ revision: transcript.revision, fields });
  const [hint, setHint] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Any change to values or evidence invalidates earlier field checks.
  const change = (patch: Partial<MsForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setAttested(new Set());
    setResult(null);
  };
  const link = (k: MsField) => {
    const e = selectionIn(transcript);
    if (!e) return setHint("Select words inside one paragraph of the transcript above, then press the button again.");
    setHint(null);
    setEvidence((ev) => ({ ...ev, [k]: e }));
    setAttested(new Set());
    setResult(null);
  };
  const unlink = (k: MsField) => {
    setEvidence((ev) => Object.fromEntries(Object.entries(ev).filter(([f]) => f !== k)));
    setAttested(new Set());
  };

  const linked = rebaseEvidence(evidence, transcript);
  const parsed = buildMeasurement(id, form, linked);
  const proposal = parsed.success ? parsed.data : null;
  const verification = method && attested.size === MS_FIELDS.length ? { method, verifiedAt: new Date().toISOString(), attestedFields: [...attested] } : null;
  const problems = proposal ? measurementBlockers(transcript, proposal, verification) : ["Keep each value under 200 characters."];
  const ready = !!proposal && !!verification && problems.length === 0;
  const segs = new Map(transcript.segments.map((s) => [s.id, s]));

  const apply = async () => {
    if (!proposal || !verification || !plans || !active) return;
    setBusy(true);
    try {
      const r = await manager.commit(session, (pid) =>
        plans.applyMeasurement({
          activeProfileId: pid,
          record: candidateRecord(transcript, proposal, 1, verification),
          transcript: retained ? null : transcript,
        }),
      );
      setResult(r.created ? `Measurement task added to ${active.displayName}'s care plan.` : "Already in the care plan. Nothing was added twice.");
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      setResult(e instanceof ApplyRejected ? explainMeasurement(e.reason) : "Couldn't save. Nothing was added.");
    } finally {
      setBusy(false);
    }
  };

  const evidenceRow = (k: MsField) => {
    const e = linked[k];
    return (
      <div className="evidence-row">
        <button type="button" className="button" onClick={() => link(k)} aria-label={`Use selected words for measurement ${MS_LABELS[k]}`}>
          Use selected words
        </button>
        {e && (
          <>
            <q className="evidence-quote" lang={lang}>
              {e.quote}
            </q>
            <button type="button" className="link-button" onClick={() => unlink(k)} aria-label={`Remove words for measurement ${MS_LABELS[k]}`}>
              Remove
            </button>
          </>
        )}
      </div>
    );
  };

  return (
    <section className="section receipt" aria-labelledby="ms-heading" hidden={hidden}>
      <h3 id="ms-heading" className="section-heading">
        Add a measurement task from this transcript
      </h3>
      <p className="hint">
        Use the doctor&apos;s own words. Leave out units and targets the doctor did not give; Sva never fills them in.
      </p>

      <div className="form">
        <div className="field">
          <label className="field-label" htmlFor="ms-metric">
            What to measure
          </label>
          <input id="ms-metric" className="input" value={form.metric} onChange={(e) => change({ metric: e.target.value })} />
          {evidenceRow("metric")}
        </div>
        <div className="field">
          <label className="field-label" htmlFor="ms-freq">
            How often
          </label>
          <select id="ms-freq" className="select" value={form.frequency} onChange={(e) => change({ frequency: e.target.value as MsForm["frequency"] })}>
            <option value="">Not specified</option>
            <option value="daily">Daily</option>
            <option value="twice_daily">Twice daily</option>
            <option value="weekly">Weekly</option>
          </select>
          {evidenceRow("frequency")}
        </div>
        <div className="field">
          <label className="field-label" htmlFor="ms-timing">
            When (as the doctor said it, if stated)
          </label>
          <input id="ms-timing" className="input" placeholder="every morning" value={form.timing} onChange={(e) => change({ timing: e.target.value })} />
          {evidenceRow("timing")}
        </div>
      </div>
      {hint && (
        <p className="hint" role="alert">
          {hint}
        </p>
      )}

      {proposal && (
        <div className="receipt-card">
          <h3 className="section-heading">Care Receipt</h3>
          <p className="row-meta">
            Measurement task · <span className="state state-pending">Needs confirmation</span>
          </p>
          <dl className="receipt-fields">
            {MS_FIELDS.map((k) => {
              const v = shown(proposal, k);
              const e = proposal[k].evidence;
              return (
                <div key={k} className="receipt-field">
                  <dt>{MS_LABELS[k]}</dt>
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
            <div className="receipt-field">
              <dt>Unit and target</dt>
              <dd>
                <span className="muted">Not given in the consultation</span>
              </dd>
            </div>
          </dl>

          <fieldset className="field">
            <legend className="field-label">How did you confirm it?</legend>
            <label className="choice">
              <input type="radio" name="ms-method" checked={method === "prescription_checked"} onChange={() => { setMethod("prescription_checked"); setResult(null); }} /> I checked it against the written note or prescription
            </label>
            <label className="choice">
              <input type="radio" name="ms-method" checked={method === "clinician_confirmed"} onChange={() => { setMethod("clinician_confirmed"); setResult(null); }} /> The clinician confirmed it with me
            </label>
          </fieldset>
          <fieldset className="field">
            <legend className="field-label">Check each field</legend>
            {MS_FIELDS.map((k) => (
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
                {MS_LABELS[k]}: {shown(proposal, k) ?? "Not specified"}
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
      {!verification && proposal && problems.length === 0 && <p className="hint">Choose how you confirmed it and check every field.</p>}
      <div className="actions">
        <button type="button" className="button button-primary" disabled={!ready || busy} onClick={() => void apply()}>
          Add measurement task
        </button>
      </div>
      {result && (
        <p className="notice" role="status">
          {result}
        </p>
      )}
    </section>
  );
}
