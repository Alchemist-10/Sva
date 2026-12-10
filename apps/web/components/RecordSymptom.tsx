"use client";

import { ArrowRight, CalendarDays, Check, NotebookPen, Phone, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { type StoredSymptom, SymptomRejected } from "@/lib/db/symptoms";
import { fmtDate, fmtDateLong, localDateIn } from "@/lib/plan/dates";
import { draftSymptom, MAX_DAYS_AGO, MAX_SYMPTOM_CHARS, type Onset, type OnsetKind, type SymptomDraft } from "@/lib/plan/symptom";
import { useT } from "@/lib/i18n/context";
import type { TFunction } from "@/lib/i18n/t";
import type { MessageKey } from "@/lib/i18n/messages";
import { type Session, StaleSessionError } from "@/lib/session/session";
import { useProfiles } from "./ProfileProvider";
import { IconInput, Sheet, Steps } from "./ui/Sheet";

type Step =
  | { kind: "closed" }
  | { kind: "editing" }
  | { kind: "preview"; id: string; session: Session; draft: SymptomDraft }
  | { kind: "urgent" };

const ONSETS: { kind: OnsetKind; label: MessageKey }[] = [
  { kind: "today", label: "today.onset.label.today" },
  { kind: "yesterday", label: "today.onset.label.yesterday" },
  { kind: "days_ago", label: "today.onset.label.daysAgo" },
  { kind: "date", label: "today.onset.label.date" },
  { kind: "not_sure", label: "today.onset.label.notSure" },
];

// The stored onset.raw stays English data; only the displayed wording is translated.
const fmtOnset = (o: Onset, t: TFunction) =>
  o.localDate
    ? t("today.onset.since", { date: fmtDateLong(o.localDate) })
    : t("today.onset.notGiven");

// Records the user's own words and stated onset. No interpretation, no advice.
export function RecordSymptom() {
  const { active, symptoms, session: manager } = useProfiles();
  const t = useT();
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
    load().then(
      (d) => live && d && setList(d),
      () => live && setError(t("today.symptom.loadError")),
    );
    return () => {
      live = false;
    };
  }, [load, t]);

  if (!active || !symptoms) return null;
  const items = list && list.profileId === active.id ? list.items : [];
  const today = localDateIn(new Date(), active.timezone);

  const preview = () => {
    setNotice(null);
    setError(null);
    const value = onset === "days_ago" ? days : onset === "date" ? date : undefined;
    const r = draftSymptom(
      {
        text,
        onset: onset ? { kind: onset, value } : null,
        now: new Date(),
        timeZone: active.timezone,
      },
      t,
    );
    if (r.kind === "urgent") return setStep({ kind: "urgent" });
    if (r.kind === "clarify") return setQuestions(r.questions);
    setQuestions([]);
    setStep({ kind: "preview", id: crypto.randomUUID(), session: manager.current(), draft: r.draft });
  };

  const save = async (s: Extract<Step, { kind: "preview" }>) => {
    try {
      const r = await manager.commit(s.session, (pid) =>
        symptoms.record({
          activeProfileId: pid,
          draft: s.draft,
          id: s.id,
          now: new Date(),
        }),
      );
      setNotice(
        r.created ? t("today.symptom.saved") : t("today.symptom.already"),
      );
      setStep({ kind: "closed" });
      reset();
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      if (e instanceof SymptomRejected && e.reason === "urgent") return setStep({ kind: "urgent" });
      setError(
        e instanceof SymptomRejected && e.reason === "profile"
          ? t("today.symptom.profileChanged")
          : t("today.symptom.saveError"),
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
    const r = draftSymptom(
      { text, onset: null, now: new Date(), timeZone: active.timezone },
      t,
    );
    if (r.kind === "urgent") return setStep({ kind: "urgent" });
    setQuestions([]);
    setPart(2);
  };
  const tooLong = text.trim().length > MAX_SYMPTOM_CHARS;
  const onsetOk = onset !== null && (onset !== "days_ago" || days.trim() !== "") && (onset !== "date" || date !== "");

  return (
    <>
      <div className="card-head">
        <h3 className="section-heading">{t("today.symptom.heading")}</h3>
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
          {t("today.symptom.add")}
        </button>
      </div>
      {items.length === 0 ? (
        <p className="empty-inline">
          <NotebookPen size={18} strokeWidth={1.75} aria-hidden="true" />
          {t("today.symptom.empty")}
        </p>
      ) : (
        <ul className="rows" aria-label={t("today.symptom.listAria")}>
          {items.map((s) => (
            <li key={s.id} className="row">
              <span className="row-title segment-text">{s.description}</span>
              <span className="state">{t("today.symptom.selfReported")}</span>
              <span className="row-meta">
                {fmtOnset(s.onset, t)} ·{" "}
                {t("today.symptom.recorded", {
                  date: fmtDate(localDateIn(s.recordedAt, active.timezone)),
                })}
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
          title={
            step.kind === "urgent"
              ? t("today.urgent.heading")
              : step.kind === "preview"
                ? t("today.symptom.sheetCheck")
                : t("today.symptom.sheetRecord")
          }
          icon={step.kind === "urgent" ? <Phone size={20} strokeWidth={1.75} /> : <NotebookPen size={20} strokeWidth={1.75} />}
          onClose={close}
        >
          {step.kind === "urgent" && (
            <div className="urgent" role="alert">
              <p className="urgent-message">{t("today.urgent.message")}</p>
              <p>
                <a className="button button-danger button-large" href="tel:112">
                  <Phone size={18} strokeWidth={1.75} aria-hidden="true" />
                  {t("today.urgent.call112")}
                </a>
              </p>
              <p className="hint">
                <span>{t("today.urgent.disclaimer")}</span>{" "}
                <span>{t("today.urgent.nothingSaved")}</span>
              </p>
              <button type="button" className="button button-ghost" onClick={() => setStep({ kind: "editing" })}>
                {t("today.symptom.back")}
              </button>
            </div>
          )}
          {step.kind === "editing" && (
            <>
              <Steps at={part} of={3} />
              {part === 1 ? (
                <div className="form">
                  <label className="step-question" htmlFor="symptom-text">
                    {t("today.symptom.words")}
                  </label>
                  <textarea
                    id="symptom-text"
                    className="textarea"
                    placeholder={t("today.symptom.placeholder")}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    aria-describedby="symptom-text-hint"
                  />
                  <span id="symptom-text-hint" className={tooLong ? "hint hint-warn" : "hint"}>
                    {t("today.symptom.counter", {
                      count: text.trim().length,
                      max: MAX_SYMPTOM_CHARS,
                    })}
                  </span>
                  <div className="sheet-actions">
                    <button type="button" className="button button-primary button-large" disabled={!text.trim() || tooLong} onClick={next}>
                      {t("today.symptom.next")}
                      <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="form">
                  <p className="step-question">
                    {t("today.symptom.whenStarted")}
                  </p>
                  <div
                    className="chip-row"
                    role="radiogroup"
                    aria-label={t("today.symptom.whenStarted")}
                  >
                    {ONSETS.map((o) => (
                      <button key={o.kind} type="button" role="radio" aria-checked={onset === o.kind} className="chip" onClick={() => setOnset(o.kind)}>
                        {t(o.label)}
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
                        aria-label={t("today.symptom.daysAgoAria")}
                        value={days}
                        onChange={(e) => setDays(e.target.value)}
                      />
                      <span className="row-meta">
                        {t("today.symptom.daysAgo")}
                      </span>
                    </span>
                  )}
                  {onset === "date" && (
                    <IconInput icon={<CalendarDays size={18} strokeWidth={1.75} />}>
                      <input
                        type="date"
                        className="input"
                        aria-label={t("today.symptom.dateAria")}
                        max={today}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                      />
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
                      {t("today.symptom.back")}
                    </button>
                    <button type="button" className="button button-primary button-large" disabled={!onsetOk} onClick={preview}>
                      {t("today.symptom.review")}
                      <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          {step.kind === "preview" && (
            <div
              className="form"
              role="group"
              aria-label={t("today.symptom.checkAria")}
            >
              <Steps at={3} of={3} />
              <p className="symptom-quote segment-text">{step.draft.description}</p>
              <dl className="receipt-fields">
                <div className="receipt-field">
                  <dt>{t("today.symptom.savingFor")}</dt>
                  <dd>{active.displayName}</dd>
                </div>
                <div className="receipt-field">
                  <dt>{t("today.symptom.started")}</dt>
                  <dd>
                    {fmtOnset(step.draft.onset, t)}
                    {step.draft.onset.localDate &&
                    step.draft.onset.raw !== step.draft.onset.localDate
                      ? ` ${t("today.symptom.youChose", { raw: step.draft.onset.raw })}`
                      : ""}
                  </dd>
                </div>
              </dl>
              <p className="hint">{t("today.symptom.selfNote")}</p>
              <div className="sheet-actions sheet-actions-row">
                <button type="button" className="button button-ghost" onClick={() => setStep({ kind: "editing" })}>
                  {t("today.symptom.edit")}
                </button>
                <button type="button" className="button button-primary button-large" onClick={() => void save(step)}>
                  <Check size={18} strokeWidth={2} aria-hidden="true" />
                  {t("today.symptom.save")}
                </button>
              </div>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
