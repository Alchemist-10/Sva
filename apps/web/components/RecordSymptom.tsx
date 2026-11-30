"use client";

import { NotebookPen } from "lucide-react";

import { useCallback, useEffect, useState } from "react";
import { type StoredSymptom, SymptomRejected } from "@/lib/db/symptoms";
import { fmtDate, fmtDateLong, localDateIn } from "@/lib/plan/dates";
import { draftSymptom, MAX_DAYS_AGO, MAX_SYMPTOM_CHARS, type Onset, type OnsetKind, type SymptomDraft } from "@/lib/plan/symptom";
import { URGENT_DISCLAIMER, URGENT_MESSAGE } from "@/lib/plan/urgent";
import { type Session, StaleSessionError } from "@/lib/session/session";
import { useProfiles } from "./ProfileProvider";

type Step =
  | { kind: "closed" }
  | { kind: "editing" }
  | { kind: "preview"; id: string; session: Session; draft: SymptomDraft }
  | { kind: "urgent" };

const ONSETS: { kind: OnsetKind; label: string }[] = [
  { kind: "today", label: "Today" },
  { kind: "yesterday", label: "Yesterday" },
  { kind: "days_ago", label: "A number of days ago" },
  { kind: "date", label: "On a date" },
  { kind: "not_sure", label: "Not sure" },
];

const fmtOnset = (o: Onset) => (o.localDate ? `Since ${fmtDateLong(o.localDate)}` : "Onset not given");

// Records the user's own words and stated onset. No interpretation, no advice.
export function RecordSymptom() {
  const { active, symptoms, session: manager } = useProfiles();
  const [step, setStep] = useState<Step>({ kind: "closed" });
  const [text, setText] = useState("");
  const [onset, setOnset] = useState<OnsetKind | null>(null);
  const [days, setDays] = useState("");
  const [date, setDate] = useState("");
  const [questions, setQuestions] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [list, setList] = useState<{ profileId: string; items: StoredSymptom[] } | null>(null);

  const reset = () => {
    setText("");
    setOnset(null);
    setDays("");
    setDate("");
    setQuestions([]);
  };

  // A profile switch closes the form and any preview so nothing is saved for the wrong profile.
  const [shownFor, setShownFor] = useState(active?.id);
  if (shownFor !== active?.id) {
    setShownFor(active?.id);
    setStep({ kind: "closed" });
    reset();
    setNotice(null);
    setError(null);
  }

  const load = useCallback(async () => {
    if (!symptoms || !active) return null;
    return { profileId: active.id, items: await symptoms.list(active.id) };
  }, [symptoms, active]);

  useEffect(() => {
    let live = true;
    load().then((d) => live && d && setList(d), () => live && setError("Couldn't read recorded symptoms."));
    return () => {
      live = false;
    };
  }, [load]);

  if (!active || !symptoms) return null;
  const items = list && list.profileId === active.id ? list.items : [];
  const today = localDateIn(new Date(), active.timezone);

  const preview = () => {
    setNotice(null);
    setError(null);
    const value = onset === "days_ago" ? days : onset === "date" ? date : undefined;
    const r = draftSymptom({ text, onset: onset ? { kind: onset, value } : null, now: new Date(), timeZone: active.timezone });
    if (r.kind === "urgent") return setStep({ kind: "urgent" });
    if (r.kind === "clarify") return setQuestions(r.questions);
    setQuestions([]);
    setStep({ kind: "preview", id: crypto.randomUUID(), session: manager.current(), draft: r.draft });
  };

  const save = async (s: Extract<Step, { kind: "preview" }>) => {
    try {
      const r = await manager.commit(s.session, (pid) => symptoms.record({ activeProfileId: pid, draft: s.draft, id: s.id, now: new Date() }));
      setNotice(r.created ? "Saved as a self-reported symptom." : "Already saved. Nothing was changed.");
      setStep({ kind: "closed" });
      reset();
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      if (e instanceof SymptomRejected && e.reason === "urgent") return setStep({ kind: "urgent" });
      setError(
        e instanceof SymptomRejected && e.reason === "profile"
          ? "The active profile changed. Nothing was saved."
          : "Couldn't save the symptom. Nothing was saved.",
      );
      setStep({ kind: "editing" });
    }
    const d = await manager.guard(s.session, load()).catch(() => null);
    if (d) setList(d);
  };

  return (
    <>
      <h3 className="section-heading">Symptoms</h3>
      {step.kind === "closed" && (
        <p>
          <button
            type="button"
            className="button"
            onClick={() => {
              setNotice(null);
              setError(null);
              setStep({ kind: "editing" });
            }}
          >
            <NotebookPen size={18} strokeWidth={1.75} aria-hidden="true" />
            Record a symptom
          </button>
        </p>
      )}
      {step.kind === "urgent" && (
        <div className="urgent" role="alert">
          <p className="urgent-message">{URGENT_MESSAGE}</p>
          <p>
            <a className="button button-danger" href="tel:112">
              Call 112
            </a>
          </p>
          <p className="hint">{URGENT_DISCLAIMER} Nothing was saved.</p>
          <button type="button" className="link-button" onClick={() => setStep({ kind: "editing" })}>
            Back
          </button>
        </div>
      )}
      {step.kind === "editing" && (
        <div className="form" role="group" aria-label="Record a symptom">
          <div className="field">
            <label className="field-label" htmlFor="symptom-text">
              In your own words, what are you feeling?
            </label>
            <textarea id="symptom-text" className="textarea" value={text} onChange={(e) => setText(e.target.value)} aria-describedby="symptom-text-hint" />
            <span id="symptom-text-hint" className="hint">
              Saved exactly as you write it. {text.trim().length}/{MAX_SYMPTOM_CHARS} characters.
            </span>
          </div>
          <fieldset className="field">
            <legend className="field-label">When did it start?</legend>
            {ONSETS.map((o) => (
              <label key={o.kind} className="choice">
                <input type="radio" name="symptom-onset" checked={onset === o.kind} onChange={() => setOnset(o.kind)} /> {o.label}
              </label>
            ))}
            {onset === "days_ago" && (
              <span className="inline">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_DAYS_AGO}
                  className="input input-num"
                  aria-label="Number of days ago"
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                />
                <span className="row-meta">days ago</span>
              </span>
            )}
            {onset === "date" && (
              <input type="date" className="input input-unit" aria-label="Date it started" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
            )}
          </fieldset>
          {questions.length > 0 && (
            <ul className="hint" role="alert">
              {questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          )}
          <span className="inline">
            <button type="button" className="button button-primary" onClick={preview}>
              Preview
            </button>
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setStep({ kind: "closed" });
                reset();
              }}
            >
              Cancel
            </button>
          </span>
        </div>
      )}
      {step.kind === "preview" && (
        <div className="report-preview" role="group" aria-label="Check the symptom before saving">
          <p className="row-meta">Self-reported. Check the details before saving.</p>
          <dl className="receipt-fields">
            <div className="receipt-field">
              <dt>Saving for</dt>
              <dd>{active.displayName}</dd>
            </div>
            <div className="receipt-field">
              <dt>Your words</dt>
              <dd className="segment-text">{step.draft.description}</dd>
            </div>
            <div className="receipt-field">
              <dt>Started</dt>
              <dd>
                {fmtOnset(step.draft.onset)}
                {step.draft.onset.localDate && step.draft.onset.raw !== step.draft.onset.localDate ? ` (you chose: ${step.draft.onset.raw})` : ""}
              </dd>
            </div>
          </dl>
          <span className="inline">
            <button type="button" className="button button-primary" onClick={() => void save(step)}>
              Save
            </button>
            <button type="button" className="button" onClick={() => setStep({ kind: "editing" })}>
              Back to edit
            </button>
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setStep({ kind: "closed" });
                reset();
              }}
            >
              Cancel
            </button>
          </span>
        </div>
      )}
      {error && (
        <p className="hint" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="hint" role="status">
          {notice}
        </p>
      )}
      {items.length > 0 && (
        <ul className="rows" aria-label="Recorded symptoms">
          {items.map((s) => (
            <li key={s.id} className="row">
              <span className="row-title segment-text">{s.description}</span>
              <span className="state">Self-reported</span>
              <span className="row-meta">
                {fmtOnset(s.onset)} · recorded {fmtDate(localDateIn(s.recordedAt, active.timezone))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Symptoms are kept as you describe them, only on this device. Sva does not interpret them or give advice.</p>
    </>
  );
}
