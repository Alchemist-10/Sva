"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { QuestionMatchesResponse, type TranscriptSegment } from "@sva/contracts";
import type { ConsultationDraft, DraftStore, StoredRevision } from "@/lib/consultation/model";
import {
  answerParagraphs, matchingAnswers, MAX_QUESTION_CHARS, MAX_VISIT_QUESTIONS, type PreparedQuestion, type PreparedQuestionChange,
  semanticQuestionBatch, type AnswerPassage, type QuestionAnswer, type SemanticQuestionBatch, type VisitQuestion,
} from "@/lib/consultation/questions";
import type { Session } from "@/lib/session/session";
import { processingPlace, useHostedDemo } from "@/lib/hosting";
import { useCapability } from "@/lib/status/useCapability";
import { SpeechPlayer, VOICE_LABEL, type Voice } from "@/lib/voice/player";
import { cloudSpeechHeaders } from "@/lib/voice/cloudSpeech";
import { attachLifecycle, browserDeps, COMMAND, ConsultationRecorder } from "@/lib/voice/recorder";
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

export function PrepareQuestions({ questions, onChangeQuestions, locale, session, isCurrent, onBack }: PrepProps) {
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [recorder] = useState(() => {
    const deps = browserDeps();
    return deps ? new ConsultationRecorder(session, isCurrent, locale, deps, COMMAND) : null;
  });
  const snap = useSyncExternalStore(recorder?.subscribe ?? noopSubscribe, () => recorder?.snapshot() ?? null, () => null);
  const speech = useCapability();
  const hosted = useHostedDemo();

  useEffect(() => recorder ? attachLifecycle(recorder, window, document) : undefined, [recorder]);
  useEffect(() => recorder?.subscribe((event) => {
    if (event.phase === "done" && event.result) {
      const heard = event.result.segments.map((segment) => segment.text.trim()).filter(Boolean).join(" ");
      if (heard && heard.length <= MAX_QUESTION_CHARS) {
        setText(heard);
        setNotice("Check the transcribed question, then add it.");
      } else {
        setNotice("Try a shorter question, or type it here.");
      }
      recorder.reset();
    }
    if (event.phase === "error") setNotice("Couldn't transcribe the question. Try again or type it.");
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
      setNotice(change.kind === "add" ? "Question saved." : "Question removed.");
    } catch {
      if (isCurrent(session)) setNotice("Couldn't save the change. Try again.");
    } finally {
      if (isCurrent(session)) setSaving(false);
    }
  }

  return (
    <section className="card glass section" aria-labelledby="prepare-questions-heading">
      <button type="button" className="link-button consultation-back" onClick={onBack} disabled={saving}>
        <ArrowLeft size={17} strokeWidth={1.75} aria-hidden="true" />
        Back to consultation
      </button>
      <h2 className="section-heading" id="prepare-questions-heading">Questions for the doctor</h2>
      <p className="hint">Added questions stay on this device for this profile until you remove them. After the visit, review them with the transcript.</p>
      <p className="hint">If you speak, Sva sends the recording to {processingPlace(hosted)} to transcribe it.</p>
      {questions.length > 0 && (
        <ul className="rows">
          {questions.map((question, index) => (
            <li className="row" key={question.id}>
              <span lang={LANG[question.locale]}>{question.text}</span>
              <button type="button" className="button button-ghost" aria-label={`Remove question ${index + 1}`}
                disabled={busy || saving} onClick={() => void save({ kind: "remove", id: question.id })}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <form className="field" onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim() || full || busy || saving) return;
        void save({ kind: "add", question: { id: crypto.randomUUID(), text: text.trim(), locale } });
      }}>
        <label className="field-label" htmlFor="visit-question">Your question</label>
        <textarea id="visit-question" className="input" lang={LANG[locale]} value={text} maxLength={MAX_QUESTION_CHARS}
          disabled={busy || full || saving} onChange={(event) => setText(event.target.value)} />
        <div className="actions">
          <button type="submit" className="button button-primary" disabled={!text.trim() || full || busy || saving}>Add question</button>
          {snap?.phase === "listening" || snap?.phase === "paused" ? (
            <button type="button" className="button" onClick={() => recorder?.stop()}>Stop and transcribe question</button>
          ) : (
            <button type="button" className="button" disabled={!recorder || !speech.stt || busy || full || saving || !!text.trim()}
              onClick={() => { setNotice(""); recorder?.begin(); void recorder?.start(); }}>
              Speak question in <span lang={LANG[locale]}>{LOCALE_NAMES[locale]}</span>
            </button>
          )}
          {busy && <button type="button" className="button button-ghost" onClick={() => { recorder?.reset(); setNotice("Recording canceled."); }}>Cancel recording</button>}
        </div>
        <p className="hint" role="status">
          {saving ? "Saving…" : snap?.phase === "listening" ? "Recording your question." :
            snap?.phase === "paused" ? "Recording paused." : busy ? "Preparing your question." :
              notice || (full ? `Added ${MAX_VISIT_QUESTIONS} questions.` : "")}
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
        const response = await fetch("/api/question-matches", {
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
      if (!session.signal.aborted) setNotice("Couldn't update that question. Reopen the transcript and try again.");
    } finally {
      if (!session.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="visit-question-section" aria-labelledby="review-questions-heading">
      <h3 id="review-questions-heading" className="visit-label">Your questions</h3>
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
                {playbackBlocked && <button type="button" className="button" onClick={() => void player.resume()}>Play question</button>}
                <button type="button" className="button" onClick={() => player.stop()}>Stop reading</button>
              </>
            ) : (
              <button type="button" className="button" disabled={!tts || !!spoken} onClick={() => {
                setVoice(null);
                void player.speak(question.text, question.locale, session.signal);
                setSpoken(question.id);
              }}>Read my question aloud</button>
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
  const status = answered ? "Confirmed" : matches.length ? "Suggested" : checking ? "Checking…" : "Still open";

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
              <label className="field-label" htmlFor={`answer-${question.id}`}>Choose a possible answer</label>
              <select id={`answer-${question.id}`} className="select" value={choice} disabled={busy}
                onChange={(event) => setChoice(event.target.value)}>
                <option value="">No answer selected</option>
                {matches.map(({ segmentId, text }, index) => (
                  <option key={`${segmentId}:${index}`} value={index} lang={lang}>{text}</option>
                ))}
              </select>
            </div>
          )}
          {quote ? (
            <div className="visit-quote">
              <p className="field-label">Transcript quote</p>
              <blockquote className="segment-text" lang={lang}>{quote.text}</blockquote>
              {unknownSpeaker && <p className={answered ? "row-meta" : "visit-attribution"}>{answered ? "Speaker confirmed for this answer" : "Confirm who said this before saving"}</p>}
            </div>
          ) : !matches.length && (
            <p className="hint" role="status">
              {checking ? "Checking the transcript…" : matchingUnavailable
                ? "Automatic matching is unavailable. You can still review the transcript."
                : "No clear answer found."}
            </p>
          )}
          <div className="actions">
            {answered ? (
              <button type="button" className="button button-ghost" disabled={busy} onClick={() => saveFromDetails(null)}>Reopen question</button>
            ) : (
              <>
                {quote && (
                  <button type="button" className="button button-primary" disabled={busy}
                    onClick={() => saveFromDetails({ segmentId: quote.segmentId, excerpt: quote.text, confirmDoctor: unknownSpeaker })}>
                    {unknownSpeaker ? "Confirm the doctor said this" : "Mark answered"}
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
