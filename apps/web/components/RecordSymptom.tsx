"use client";

import { ArrowRight, CalendarDays, Check, NotebookPen, Phone, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { type StoredSymptom, SymptomRejected } from "@/lib/db/symptoms";
import { fmtDate, fmtDateLong, localDateIn } from "@/lib/plan/dates";
import { draftSymptom, MAX_DAYS_AGO, MAX_SYMPTOM_CHARS, type Onset, type OnsetKind, type SymptomDraft } from "@/lib/plan/symptom";
import { URGENT_DISCLAIMER, URGENT_MESSAGE } from "@/lib/plan/urgent";
import { type Session, StaleSessionError } from "@/lib/session/session";
import { useProfiles } from "./ProfileProvider";
import { IconInput, Sheet, Steps } from "./ui/Sheet";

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
  const [part, setPart] = useState<1 | 2>(1);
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

  const close = () => {
    setStep({ kind: "closed" });
    setPart(1);
    reset();
  };
  // Urgent wording is checked as soon as the words are entered, before asking anything else.
  const next = () => {
    const r = draftSymptom({ text, onset: null, now: new Date(), timeZone: active.timezone });
    if (r.kind === "urgent") return setStep({ kind: "urgent" });
    setQuestions([]);
    setPart(2);
  };
  const tooLong = text.trim().length > MAX_SYMPTOM_CHARS;
  const onsetOk = onset !== null && (onset !== "days_ago" || days.trim() !== "") && (onset !== "date" || date !== "");

  return (
    <>
      <div className="card-head">
        <h3 className="section-heading">Symptoms</h3>
        <button
          type="button"
          className="button button-glass button-small"
          onClick={() => {
            setNotice(null);
            setError(null);
            setPart(1);
            setStep({ kind: "editing" });
          }}
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          Add
        </button>
      </div>
      {items.length === 0 ? (
        <p className="empty-inline">
          <NotebookPen size={18} strokeWidth={1.75} aria-hidden="true" />
          Nothing recorded
        </p>
      ) : (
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
      {error && step.kind === "closed" && (
        <p className="hint" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="hint" role="status">
          {notice}
        </p>
      )}

      {step.kind !== "closed" && (
        <Sheet
          title={step.kind === "urgent" ? "Get help now" : step.kind === "preview" ? "Check and save" : "Record a symptom"}
          icon={step.kind === "urgent" ? <Phone size={20} strokeWidth={1.75} /> : <NotebookPen size={20} strokeWidth={1.75} />}
          onClose={close}
        >
          {step.kind === "urgent" && (
            <div className="urgent" role="alert">
              <p className="urgent-message">{URGENT_MESSAGE}</p>
              <p>
                <a className="button button-danger button-large" href="tel:112">
                  <Phone size={18} strokeWidth={1.75} aria-hidden="true" />
                  Call 112
                </a>
              </p>
              <p className="hint">{URGENT_DISCLAIMER} Nothing was saved.</p>
              <button type="button" className="button button-ghost" onClick={() => setStep({ kind: "editing" })}>
                Back
              </button>
            </div>
          )}
          {step.kind === "editing" && (
            <>
              <Steps at={part} of={3} />
              {part === 1 ? (
                <div className="form">
                  <label className="step-question" htmlFor="symptom-text">
                    In your own words, what are you feeling?
                  </label>
                  <textarea
                    id="symptom-text"
                    className="textarea"
                    placeholder="Headache since the morning, worse when standing"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    aria-describedby="symptom-text-hint"
                  />
                  <span id="symptom-text-hint" className={tooLong ? "hint hint-warn" : "hint"}>
                    Saved exactly as you write it · {text.trim().length}/{MAX_SYMPTOM_CHARS}
                  </span>
                  <div className="sheet-actions">
                    <button type="button" className="button button-primary button-large" disabled={!text.trim() || tooLong} onClick={next}>
                      Next
                      <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="form">
                  <p className="step-question">When did it start?</p>
                  <div className="chip-row" role="radiogroup" aria-label="When did it start?">
                    {ONSETS.map((o) => (
                      <button key={o.kind} type="button" role="radio" aria-checked={onset === o.kind} className="chip" onClick={() => setOnset(o.kind)}>
                        {o.label}
                      </button>
                    ))}
                  </div>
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
                    <IconInput icon={<CalendarDays size={18} strokeWidth={1.75} />}>
                      <input type="date" className="input" aria-label="Date it started" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
                    </IconInput>
                  )}
                  {questions.length > 0 && (
                    <ul className="problems" role="alert">
                      {questions.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  )}
                  {error && (
                    <p className="notice" role="alert">
                      {error}
                    </p>
                  )}
                  <div className="sheet-actions sheet-actions-row">
                    <button type="button" className="button button-ghost" onClick={() => setPart(1)}>
                      Back
                    </button>
                    <button type="button" className="button button-primary button-large" disabled={!onsetOk} onClick={preview}>
                      Review
                      <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          {step.kind === "preview" && (
            <div className="form" role="group" aria-label="Check the symptom before saving">
              <Steps at={3} of={3} />
              <blockquote className="evidence segment-text">{step.draft.description}</blockquote>
              <dl className="receipt-fields">
                <div className="receipt-field">
                  <dt>Saving for</dt>
                  <dd>{active.displayName}</dd>
                </div>
                <div className="receipt-field">
                  <dt>Started</dt>
                  <dd>
                    {fmtOnset(step.draft.onset)}
                    {step.draft.onset.localDate && step.draft.onset.raw !== step.draft.onset.localDate ? ` (you chose: ${step.draft.onset.raw})` : ""}
                  </dd>
                </div>
              </dl>
              <p className="hint">Self-reported. Sva does not interpret symptoms or give advice. Kept only on this device.</p>
              <div className="sheet-actions sheet-actions-row">
                <button type="button" className="button button-ghost" onClick={() => setStep({ kind: "editing" })}>
                  Edit
                </button>
                <button type="button" className="button button-primary button-large" onClick={() => void save(step)}>
                  <Check size={18} strokeWidth={2} aria-hidden="true" />
                  Save
                </button>
              </div>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
