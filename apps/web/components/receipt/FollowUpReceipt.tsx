"use client";

import type { Evidence, TranscriptRevision } from "@sva/contracts";
import { useState } from "react";
import { ApplyRejected } from "@/lib/db/plans";
import { fmtDateLong, localDateIn } from "@/lib/plan/dates";
import {
  buildFollowUp,
  emptyFuForm,
  explainFollowUp,
  followUpBlockers,
  FU_FIELDS,
  FU_LABELS,
  type FuField,
  type FuForm,
  type FollowUpProposal,
  relativeOf,
} from "@/lib/plan/followup";
import { candidateRecord, type Method, rebaseEvidence } from "@/lib/plan/medication";
import { StaleSessionError } from "@/lib/session/session";
import { speakerLabel } from "../consultation/labels";
import { useProfiles, useSession } from "../ProfileProvider";
import { selectionIn } from "./selection";

type Props = { transcript: TranscriptRevision; retained: boolean; consultationAt: string; lang: string; hidden?: boolean };

function shown(p: FollowUpProposal, k: FuField): string | null {
  if (k === "date") return p.date.value && fmtDateLong(p.date.value);
  return p[k].value;
}

export function FollowUpReceipt({ transcript, retained, consultationAt, lang, hidden = false }: Props) {
  const { active, plans, session: manager } = useProfiles();
  const session = useSession();
  const tz = active?.timezone ?? "Asia/Kolkata";
  const [id] = useState(() => crypto.randomUUID());
  const [form, setForm] = useState<FuForm>(() => emptyFuForm(localDateIn(consultationAt, tz)));
  const [evidence, setEvidence] = useState<Partial<Record<FuField, Evidence>>>({});
  const [method, setMethod] = useState<Method | "">("");
  const [checks, setChecks] = useState<{ revision: number; fields: Set<FuField> }>({ revision: 0, fields: new Set() });
  // Field checks belong to one transcript revision; a new revision clears them.
  const attested = checks.revision === transcript.revision ? checks.fields : new Set<FuField>();
  const setAttested = (fields: Set<FuField>) => setChecks({ revision: transcript.revision, fields });
  const [hint, setHint] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Any change to values or evidence invalidates earlier field checks.
  const change = (patch: Partial<FuForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setAttested(new Set());
    setResult(null);
  };
  const link = (k: FuField) => {
    const e = selectionIn(transcript);
    if (!e) return setHint("Select words inside one paragraph of the transcript above, then press the button again.");
    setHint(null);
    setEvidence((ev) => ({ ...ev, [k]: e }));
    setAttested(new Set());
    setResult(null);
  };
  const unlink = (k: FuField) => {
    setEvidence((ev) => Object.fromEntries(Object.entries(ev).filter(([f]) => f !== k)));
    setAttested(new Set());
  };

  const linked = rebaseEvidence(evidence, transcript);
  const parsed = buildFollowUp(id, form, linked);
  const proposal = parsed.success ? parsed.data : null;
  const verification = method && attested.size === FU_FIELDS.length ? { method, verifiedAt: new Date().toISOString(), attestedFields: [...attested] } : null;
  const problems = proposal ? followUpBlockers(transcript, proposal, verification) : ["Check the values: the time must look like 10:30."];
  const ready = !!proposal && !!verification && problems.length === 0;
  const segs = new Map(transcript.segments.map((s) => [s.id, s]));
  const rel = relativeOf(form);

  const apply = async () => {
    if (!proposal || !verification || !plans || !active) return;
    setBusy(true);
    try {
      const r = await manager.commit(session, (pid) =>
        plans.applyFollowUp({
          activeProfileId: pid,
          record: candidateRecord(transcript, proposal, 1, verification),
          transcript: retained ? null : transcript,
          relative: rel ? { ...rel, consultationDate: form.consultationDate } : null,
          consultationAt: retained ? null : consultationAt,
        }),
      );
      setResult(
        r.created
          ? `Follow-up reminder saved for ${active.displayName}: ${fmtDateLong(r.followUp.localDate)}. Not a booking.`
          : "Already saved. Nothing was added twice.",
      );
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      setResult(e instanceof ApplyRejected ? explainFollowUp(e.reason) : "Couldn't save. Nothing was added.");
    } finally {
      setBusy(false);
    }
  };

  const evidenceRow = (k: FuField) => {
    const e = linked[k];
    return (
      <div className="evidence-row">
        <button type="button" className="button" onClick={() => link(k)} aria-label={`Use selected words for follow-up ${FU_LABELS[k]}`}>
          Use selected words
        </button>
        {e && (
          <>
            <q className="evidence-quote" lang={lang}>
              {e.quote}
            </q>
            <button type="button" className="link-button" onClick={() => unlink(k)} aria-label={`Remove words for follow-up ${FU_LABELS[k]}`}>
              Remove
            </button>
          </>
        )}
      </div>
    );
  };

  return (
    <section className="section receipt" aria-labelledby="fu-heading" hidden={hidden}>
      <h3 id="fu-heading" className="section-heading">
        Add a follow-up from this transcript
      </h3>
      <p className="hint">
        Enter when the doctor asked to come back. Select the exact words in the transcript for each value. This saves a reminder, not a booking.
      </p>

      <div className="form">
        <fieldset className="field">
          <legend className="field-label">How was the date given?</legend>
          <label className="choice">
            <input type="radio" name="fu-mode" checked={form.mode === "relative"} onChange={() => change({ mode: "relative" })} /> As an interval, for example
            &ldquo;in two weeks&rdquo;
          </label>
          <label className="choice">
            <input type="radio" name="fu-mode" checked={form.mode === "exact"} onChange={() => change({ mode: "exact" })} /> As a calendar date
          </label>
        </fieldset>
        {form.mode === "relative" ? (
          <>
            <div className="field">
              <span className="field-label">Interval</span>
              <div className="inline">
                <input aria-label="Interval amount" className="input input-num" inputMode="numeric" value={form.amount} onChange={(e) => change({ amount: e.target.value })} />
                <select aria-label="Interval unit" className="select" value={form.unit} onChange={(e) => change({ unit: e.target.value as FuForm["unit"] })}>
                  <option value="days">days</option>
                  <option value="weeks">weeks</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="fu-consult">
                Date of the consultation
              </label>
              <input id="fu-consult" type="date" className="input" value={form.consultationDate} onChange={(e) => change({ consultationDate: e.target.value })} />
              <p className="hint">The interval counts calendar days from this date in {tz}. Change it if you typed the transcript later.</p>
            </div>
          </>
        ) : (
          <div className="field">
            <label className="field-label" htmlFor="fu-date">
              Follow-up date
            </label>
            <input id="fu-date" type="date" className="input" value={form.exactDate} onChange={(e) => change({ exactDate: e.target.value })} />
          </div>
        )}
        {proposal?.date.value && form.mode === "relative" && rel && (
          <p className="notice" aria-live="polite">
            {rel.amount} {rel.unit} after {fmtDateLong(form.consultationDate)} is <strong>{fmtDateLong(proposal.date.value)}</strong>.
          </p>
        )}
        {evidenceRow("date")}
        <div className="field">
          <label className="field-label" htmlFor="fu-time">
            Time (only if the doctor gave one)
          </label>
          <input id="fu-time" type="time" className="input" value={form.time} onChange={(e) => change({ time: e.target.value })} />
          {evidenceRow("time")}
        </div>
        <div className="field">
          <label className="field-label" htmlFor="fu-place">
            Place (only if stated)
          </label>
          <input id="fu-place" className="input" value={form.facility} onChange={(e) => change({ facility: e.target.value })} />
          {evidenceRow("facility")}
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
            Follow-up reminder · <span className="state state-pending">Needs confirmation</span>
          </p>
          <dl className="receipt-fields">
            {FU_FIELDS.map((k) => {
              const v = shown(proposal, k);
              const e = proposal[k].evidence;
              return (
                <div key={k} className="receipt-field">
                  <dt>{FU_LABELS[k]}</dt>
                  <dd>
                    {v ?? <span className="muted">Not specified</span>}
                    {k === "date" && v && !proposal.time.value && <span className="muted"> (date only)</span>}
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

          <fieldset className="field">
            <legend className="field-label">How did you confirm it?</legend>
            <label className="choice">
              <input type="radio" name="fu-method" checked={method === "prescription_checked"} onChange={() => { setMethod("prescription_checked"); setResult(null); }} /> I checked it against the written note or prescription
            </label>
            <label className="choice">
              <input type="radio" name="fu-method" checked={method === "clinician_confirmed"} onChange={() => { setMethod("clinician_confirmed"); setResult(null); }} /> The clinician confirmed it with me
            </label>
          </fieldset>
          <fieldset className="field">
            <legend className="field-label">Check each field</legend>
            {FU_FIELDS.map((k) => (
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
                {FU_LABELS[k]}: {shown(proposal, k) ?? "Not specified"}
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
          Save follow-up reminder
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
