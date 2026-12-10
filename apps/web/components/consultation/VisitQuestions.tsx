"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { QuestionMatchesResponse, type TranscriptSegment } from "@sva/contracts";
import type { ConsultationDraft, DraftStore, StoredRevision } from "@/lib/consultation/model";
import {
  answerParagraphs, matchingAnswers, MAX_QUESTION_CHARS, MAX_VISIT_QUESTIONS, type PreparedQuestion, type PreparedQuestionChange,
  semanticQuestionBatch, type AnswerPassage, type QuestionAnswer, type SemanticQuestionBatch, type VisitQuestion,
} from "@/lib/consultation/questions";
import { apiUrl } from "@/lib/platform/api";
import type { Session } from "@/lib/session/session";
import { useCapability } from "@/lib/status/useCapability";
import { SpeechPlayer, VOICE_LABEL, type Voice } from "@/lib/voice/player";
import { cloudSpeechHeaders } from "@/lib/voice/cloudSpeech";
import { attachLifecycle, browserDeps, COMMAND, ConsultationRecorder } from "@/lib/voice/recorder";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n/messages";
import { useSession } from "../ProfileProvider";
import { LANG, LOCALE_NAMES } from "./labels";

const noopSubscribe = () => () => {};

type PrepProps = {
  questions: PreparedQuestion[];
  onChangeQuestions: (change: PreparedQuestionChange) => Promise<void>;
  locale: ConsultationDraft["locale"];
  session: Session;
  isCurrent: (s: Session) => boolean;
  onBack: () => void;
};

type PrepNotice = "" | "heard" | "tryShorter" | "transcribeFailed" | "added" | "removed" | "saveFailed" | "canceled";

const PREP_NOTICE_KEYS = {
  heard: "consultation.question.notice.heard",
  tryShorter: "consultation.question.notice.tryShorter",
  transcribeFailed: "consultation.question.notice.transcribeFailed",
  added: "consultation.question.notice.added",
  removed: "consultation.question.notice.removed",
  saveFailed: "consultation.question.notice.saveFailed",
  canceled: "consultation.question.notice.canceled",
} as const satisfies Record<Exclude<PrepNotice, "">, MessageKey>;

export function PrepareQuestions({ questions, onChangeQuestions, locale, session, isCurrent, onBack }: PrepProps) {
  const t = useT();
  const [text, setText] = useState("");
  const [notice, setNotice] = useState<PrepNotice>("");
  const [saving, setSaving] = useState(false);
  const [recorder] = useState(() => {
    const deps = browserDeps();
    return deps ? new ConsultationRecorder(session, isCurrent, locale, deps, COMMAND) : null;
  });
  const snap = useSyncExternalStore(recorder?.subscribe ?? noopSubscribe, () => recorder?.snapshot() ?? null, () => null);
  const speech = useCapability();

  useEffect(() => recorder ? attachLifecycle(recorder, window, document) : undefined, [recorder]);
  useEffect(() => recorder?.subscribe((event) => {
    if (event.phase === "done" && event.result) {
      const heard = event.result.segments.map((segment) => segment.text.trim()).filter(Boolean).join(" ");
      if (heard && heard.length <= MAX_QUESTION_CHARS) {
        setText(heard);
        setNotice("heard");
      } else {
        setNotice("tryShorter");
      }
      recorder.reset();
    }
    if (event.phase === "error") setNotice("transcribeFailed");
  }), [recorder]);

  const full = questions.length >= MAX_VISIT_QUESTIONS;
  const busy = snap != null && ["requesting", "listening", "paused", "stopping", "transcribing"].includes(snap.phase);

  async function save(change: PreparedQuestionChange) {
    setSaving(true);
    setNotice("");
    try {
      await onChangeQuestions(change);
      if (!isCurrent(session)) return;
      if (change.kind === "add") setText("");
      setNotice(change.kind === "add" ? "added" : "removed");
    } catch {
      if (isCurrent(session)) setNotice("saveFailed");
    } finally {
      if (isCurrent(session)) setSaving(false);
    }
  }

  return (
    <section className="card glass section" aria-labelledby="prepare-questions-heading">
      <button type="button" className="link-button consultation-back" onClick={onBack} disabled={saving}>
        <ArrowLeft size={17} strokeWidth={1.75} aria-hidden="true" />
        {t("consultation.question.back")}
      </button>
      <h2 className="section-heading" id="prepare-questions-heading">{t("consultation.question.title")}</h2>
      <p className="hint">{t("consultation.question.keptHint")}</p>
      <p className="hint">{t("consultation.question.speechHint")}</p>
      {questions.length > 0 && (
        <ul className="rows">
          {questions.map((question, index) => (
            <li className="row" key={question.id}>
              <span lang={LANG[question.locale]}>{question.text}</span>
              <button type="button" className="button button-ghost" aria-label={t("consultation.question.removeAria", { n: index + 1 })}
                disabled={busy || saving} onClick={() => void save({ kind: "remove", id: question.id })}>{t("consultation.question.remove")}</button>
            </li>
          ))}
        </ul>
      )}
      <form className="field" onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim() || full || busy || saving) return;
        void save({ kind: "add", question: { id: crypto.randomUUID(), text: text.trim(), locale } });
      }}>
        <label className="field-label" htmlFor="visit-question">{t("consultation.question.yours")}</label>
        <textarea id="visit-question" className="input" lang={LANG[locale]} value={text} maxLength={MAX_QUESTION_CHARS}
          disabled={busy || full || saving} onChange={(event) => setText(event.target.value)} />
        <div className="actions">
          <button type="submit" className="button button-primary" disabled={!text.trim() || full || busy || saving}>{t("consultation.question.add")}</button>
          {snap?.phase === "listening" || snap?.phase === "paused" ? (
            <button type="button" className="button" onClick={() => recorder?.stop()}>{t("consultation.question.stop")}</button>
          ) : (
            <button type="button" className="button" disabled={!recorder || !speech.stt || busy || full || saving || !!text.trim()}
              onClick={() => { setNotice(""); recorder?.begin(); void recorder?.start(); }}>
              {t("consultation.question.speak", { language: LOCALE_NAMES[locale] })}
            </button>
          )}
          {busy && <button type="button" className="button button-ghost" onClick={() => { recorder?.reset(); setNotice("canceled"); }}>{t("consultation.question.cancel")}</button>}
        </div>
        <p className="hint" role="status">
          {saving ? t("consultation.question.saving") : snap?.phase === "listening" ? t("consultation.question.recording") :
            snap?.phase === "paused" ? t("consultation.question.paused") : busy ? t("consultation.question.preparing") :
              notice ? t(PREP_NOTICE_KEYS[notice]) : full ? t("consultation.question.full", { max: MAX_VISIT_QUESTIONS }) : ""}
        </p>
      </form>
    </section>
  );
}

type ReviewProps = {
  draft: ConsultationDraft;
  revision: StoredRevision;
  store: DraftStore;
  onSaved: (draft: ConsultationDraft) => void;
};

export function ReviewQuestions({ draft, revision, store, onSaved }: ReviewProps) {
  const [busy, setBusy] = useState(false);
  const t = useT();
  const [notice, setNotice] = useState("");
  const [spoken, setSpoken] = useState<string | null>(null);
  const [voice, setVoice] = useState<Voice | null>(null);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [player] = useState(() => new SpeechPlayer({
    fetch: (...args) => fetch(...args),
    createAudio: () => new Audio(),
    createUrl: (blob) => URL.createObjectURL(blob),
    revokeUrl: (url) => URL.revokeObjectURL(url),
    speechHeaders: cloudSpeechHeaders,
    preferDeviceVoice: true,
    onVoice: setVoice,
    onState: (state, message) => {
      if (state === "idle" || state === "error") setSpoken(null);
      setPlaybackBlocked(state === "blocked");
      setNotice(message ?? "");
    },
  }));
  useEffect(() => () => player.stop(), [player]);
  const session = useSession();
  const { tts } = useCapability();
  const paragraphs = useMemo(() => answerParagraphs(revision.segments), [revision.segments]);
  const batch = useMemo(() => semanticQuestionBatch(draft.questions ?? [], paragraphs),
    [draft.questions, paragraphs]);
  const [checked, setChecked] = useState<{
    batch: SemanticQuestionBatch;
    session: Session;
    matches: Map<string, AnswerPassage>;
    unavailable: boolean;
  } | null>(null);
  const current = checked?.batch === batch && checked.session === session ? checked : null;

  useEffect(() => {
    if (!batch) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, session.signal]);

    async function check(queued: SemanticQuestionBatch) {
      const matches = new Map<string, AnswerPassage>();
      let unavailable = false;
      try {
        const response = await fetch(apiUrl("/api/question-matches"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(queued.request),
          signal,
        });
        if (!response.ok) throw new Error("Matching unavailable");
        const result = QuestionMatchesResponse.parse(await response.json());
        if (result.matches.length !== queued.questionIds.length) throw new Error("Invalid match count");
        result.matches.forEach((index, row) => {
          if (index === null) return;
          if (!queued.request.questions[row].candidates.includes(index)) throw new Error("Invalid passage index");
          matches.set(queued.questionIds[row], queued.passages[index]);
        });
      } catch {
        unavailable = true;
        matches.clear();
      }
      if (!signal.aborted) setChecked({ batch: queued, session, matches, unavailable });
    }
    const start = setTimeout(() => void check(batch), 0);
    return () => {
      clearTimeout(start);
      controller.abort();
    };
  }, [batch, session]);

  const lang = LANG[draft.locale];
  const questions = draft.questions ?? [];
  if (!questions.length) return null;

  async function save(questionId: string, answer: QuestionAnswer) {
    setBusy(true);
    setNotice("");
    try {
      const saved = await store.setQuestionAnswer(draft.profileId, draft.id, revision.revision, questionId, answer);
      if (!session.signal.aborted) onSaved(saved);
    } catch {
      if (!session.signal.aborted) setNotice(t("consultation.review.updateFailed"));
    } finally {
      if (!session.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="visit-question-section" aria-labelledby="review-questions-heading">
      <h3 id="review-questions-heading" className="visit-label">{t("consultation.review.questionsTitle")}</h3>
      <ul className="visit-question-list">
        {questions.map((question) => (
          <QuestionReviewRow key={question.id}
            question={question} paragraphs={paragraphs} lang={lang} busy={busy}
            suggestion={current?.matches.get(question.id)}
            checking={!!batch?.questionIds.includes(question.id) && !current}
            matchingUnavailable={!!batch?.questionIds.includes(question.id) && !!current?.unavailable}
            onSave={(answer) => void save(question.id, answer)}
            playback={spoken === question.id ? (
              <>
                {playbackBlocked && <button type="button" className="button" onClick={() => void player.resume()}>{t("consultation.review.play")}</button>}
                <button type="button" className="button" onClick={() => player.stop()}>{t("consultation.review.stopReading")}</button>
              </>
            ) : (
              <button type="button" className="button" disabled={!tts || !!spoken} onClick={() => {
                setVoice(null);
                void player.speak(question.text, question.locale, session.signal);
                setSpoken(question.id);
              }}>{t("consultation.review.readAloud")}</button>
            )} />
        ))}
      </ul>
      {voice && <p className="row-meta">{VOICE_LABEL[voice]}</p>}
      <p className="hint" role="status">{notice}</p>
    </section>
  );
}

type RowProps = {
  question: VisitQuestion;
  paragraphs: TranscriptSegment[];
  lang: string;
  busy: boolean;
  onSave: (answer: QuestionAnswer) => void;
  playback: React.ReactNode;
  suggestion?: AnswerPassage;
  checking: boolean;
  matchingUnavailable: boolean;
};

function QuestionReviewRow({
  question, paragraphs, lang, busy, onSave, playback, suggestion, checking, matchingUnavailable,
}: RowProps) {
  const matches = suggestion ? [suggestion] : matchingAnswers(question.text, paragraphs);
  const [choice, setChoice] = useState("");
  const saved = paragraphs.find(({ id }) => id === question.answerSegmentId);
  const answered = !!saved && (saved.speaker !== "unknown" || !!question.answerSpeakerConfirmed);
  const selected = choice ? matches[Number(choice)] : matches.length === 1 ? matches[0] : undefined;
  const quote = answered && saved ? { segmentId: saved.id, text: question.answerExcerpt ?? saved.text } : selected;
  const unknownSpeaker = paragraphs.find(({ id }) => id === quote?.segmentId)?.speaker === "unknown";
  const trigger = useRef<HTMLElement>(null);
  const t = useT();
  const status = answered ? t("consultation.answer.confirmed") : matches.length ? t("consultation.answer.suggested") : checking ? t("consultation.answer.checking") : t("consultation.answer.open");

  const saveFromDetails = (answer: QuestionAnswer) => {
    trigger.current?.focus();
    onSave(answer);
  };

  return (
    <li className={answered ? "visit-question visit-verified" : "visit-question"}>
      <details className="visit-disclosure">
        <summary ref={trigger} className="visit-disclosure-summary">
          <span className="visit-question-copy">
            <span className="row-title ayu-caption" lang={LANG[question.locale]}>{question.text}</span>
            {quote && <q className="row-meta visit-question-preview" lang={lang}>{quote.text}</q>}
          </span>
          <span className="visit-disclosure-end">
            <span className={answered ? "state state-ready" : matches.length || checking ? "state" : "state state-pending"}>{status}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </span>
        </summary>
        <div className="visit-disclosure-body">
          {!answered && matches.length > 1 && (
            <div className="field">
              <label className="field-label" htmlFor={`answer-${question.id}`}>{t("consultation.answer.choose")}</label>
              <select id={`answer-${question.id}`} className="select" value={choice} disabled={busy}
                onChange={(event) => setChoice(event.target.value)}>
                <option value="">{t("consultation.answer.none")}</option>
                {matches.map(({ segmentId, text }, index) => (
                  <option key={`${segmentId}:${index}`} value={index} lang={lang}>{text}</option>
                ))}
              </select>
            </div>
          )}
          {quote ? (
            <div className="visit-quote">
              <p className="field-label">{t("consultation.answer.quote")}</p>
              <blockquote className="segment-text" lang={lang}>{quote.text}</blockquote>
              {unknownSpeaker && <p className={answered ? "row-meta" : "visit-attribution"}>{answered ? t("consultation.answer.speakerConfirmed") : t("consultation.answer.confirmSpeaker")}</p>}
            </div>
          ) : !matches.length && (
            <p className="hint" role="status">
              {checking ? t("consultation.answer.checkingTranscript") : matchingUnavailable
                ? t("consultation.answer.unavailable")
                : t("consultation.answer.notFound")}
            </p>
          )}
          <div className="actions">
            {answered ? (
              <button type="button" className="button button-ghost" disabled={busy} onClick={() => saveFromDetails(null)}>{t("consultation.answer.reopen")}</button>
            ) : (
              <>
                {quote && (
                  <button type="button" className="button button-primary" disabled={busy}
                    onClick={() => saveFromDetails({ segmentId: quote.segmentId, excerpt: quote.text, confirmDoctor: unknownSpeaker })}>
                    {unknownSpeaker ? t("consultation.answer.confirmDoctor") : t("consultation.answer.mark")}
                  </button>
                )}
                {playback}
              </>
            )}
          </div>
        </div>
      </details>
    </li>
  );
}
