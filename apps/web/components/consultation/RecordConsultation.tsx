"use client";

import { Mic, Pause, Play, Square, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useReturnFocus } from "@/lib/a11y/focusReturn";
import type { NewDraft } from "@/lib/consultation/model";
import type { LocaleCode } from "@/lib/db/profiles";
import type { Session } from "@/lib/session/session";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n/messages";
import { summary } from "@/lib/status/capability";
import { useCapability } from "@/lib/status/useCapability";
import { cloudAvailable, readCloudSpeech } from "@/lib/voice/cloudSpeech";
import {
  attachLifecycle,
  browserDeps,
  CONSULTATION,
  ConsultationRecorder,
  draftFromTranscript,
  type Failure,
  LIMIT_MS,
  type Phase,
  type Transcript,
} from "@/lib/voice/recorder";
import { AyuAvatar } from "../ayu/AyuAvatar";
import { LANG, LOCALE_NAMES } from "./labels";

type Props = {
  profileId: string;
  profileName: string;
  locale: LocaleCode;
  session: Session;
  isCurrent: (s: Session) => boolean;
  onCreate: (input: NewDraft, retain: boolean) => Promise<void>;
  questionCount: number;
  onPrepareQuestions: () => void;
  onCaptureChange: (active: boolean) => void;
};

// Each message is a full sentence so translators can reorder it; nothing is joined from fragments.
const FAILURE_KEYS: Record<Failure, MessageKey> = {
  denied: "consultation.record.failure.denied",
  no_mic: "consultation.record.failure.noMic",
  unsupported: "consultation.record.failure.unsupported",
  recorder: "consultation.record.failure.recorder",
  too_large: "consultation.record.failure.tooLarge",
  unavailable: "consultation.record.failure.unavailable",
  no_speech: "consultation.record.failure.noSpeech",
  too_long: "consultation.record.failure.tooLong",
  rejected: "consultation.record.failure.rejected",
  invalid_reply: "consultation.record.failure.invalidReply",
};

const ANNOUNCE_KEYS: Record<Phase, MessageKey | null> = {
  idle: null,
  attesting: "consultation.record.announce.attesting",
  requesting: "consultation.record.announce.requesting",
  listening: "consultation.record.announce.listening",
  paused: "consultation.record.announce.paused",
  stopping: "consultation.record.announce.stopping",
  transcribing: "consultation.record.announce.transcribing",
  done: "consultation.record.announce.done",
  cancelled: "consultation.record.announce.cancelled",
  error: "consultation.record.announce.error",
};

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function RecordConsultation({ profileId, profileName, locale, session, isCurrent, onCreate, questionCount, onPrepareQuestions, onCaptureChange }: Props) {
  const [recordingLocale, setRecordingLocale] = useState<LocaleCode>(locale);
  // Cloud is used only when this tab opted in and the server has a key; until that check resolves, it stays local.
  const [cloudBox] = useState(() => ({ on: false }));
  const [cloud, setCloud] = useState(false);
  const [rec] = useState(() => {
    const deps = browserDeps();
    return deps ? new ConsultationRecorder(session, isCurrent, locale, deps, CONSULTATION, () => cloudBox.on) : null;
  });
  useEffect(() => {
    const ctl = new AbortController();
    void cloudAvailable(fetch, ctl.signal).then((ok) => {
      if (ctl.signal.aborted) return;
      cloudBox.on = ok && readCloudSpeech();
      setCloud(cloudBox.on);
    });
    return () => ctl.abort();
  }, [cloudBox]);
  const cap = useCapability();
  const checkAgain = cap.recheck;
  const [retain, setRetain] = useState(false);
  const [openError, setOpenError] = useState<"invalid" | "failed" | null>(null);
  const t = useT();
  const [, setTick] = useState(0);
  const snap = useSyncExternalStore(
    rec?.subscribe ?? noopSubscribe,
    () => rec?.snapshot() ?? null,
    () => null,
  );

  useEffect(() => (rec ? attachLifecycle(rec, window, document) : undefined), [rec]);

  const listening = snap?.phase === "listening";
  useEffect(() => {
    if (!listening) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [listening]);

  useEffect(() => {
    if (!rec) return;
    const open = async (t: Transcript) => {
      const input = draftFromTranscript(t, profileId, recordingLocale);
      if (!input) {
        rec.reset();
        setOpenError("invalid");
        return;
      }
      try {
        await onCreate(input, retain);
        rec.reset();
      } catch {
        rec.reset();
        setOpenError("failed");
      }
    };
    return rec.subscribe((s) => {
      if (s.phase === "done" && s.result) void open(s.result);
    });
  }, [rec, profileId, recordingLocale, retain, onCreate]);

  const sttReady = cap.stt;
  const phase = snap?.phase ?? "idle";
  const captureActive = phase !== "idle" && phase !== "cancelled" && phase !== "error";
  useEffect(() => onCaptureChange(captureActive), [captureActive, onCaptureChange]);
  const startRef = useRef<HTMLButtonElement>(null);
  useReturnFocus(phase === "attesting", startRef);
  const working = phase === "stopping" || phase === "transcribing";
  const elapsed = rec && snap ? rec.elapsed() : 0;

  return (
    <section className={`record-hero card glass-strong consultation-option record-${phase}`} aria-labelledby="record-heading">
      <div className="record-head">
        <AyuAvatar
          state={
            phase === "listening" || phase === "requesting"
              ? "listening"
              : phase === "stopping" || phase === "transcribing" || phase === "done"
                ? "thinking"
                : phase === "paused"
                  ? "sleeping"
                  : phase === "error"
                    ? "error"
                    : "idle"
          }
          size={phase === "listening" || phase === "paused" || working ? 112 : 72}
        />
        <h2 id="record-heading" className="section-heading">
          {t("consultation.record.title")}
        </h2>
      </div>
      <p className="visually-hidden" role="status">
        {ANNOUNCE_KEYS[phase] && t(ANNOUNCE_KEYS[phase])}
      </p>
      {(phase === "idle" || phase === "cancelled" || phase === "error") && (
        <button type="button" className="link-button consultation-prepare" onClick={onPrepareQuestions}>
          {questionCount ? t("consultation.record.questionsCount", { n: questionCount }) : t("consultation.record.prepareQuestions")}
        </button>
      )}
      {!rec ? (
        <p className="hint">{t(FAILURE_KEYS.unsupported)}</p>
      ) : phase === "idle" || phase === "cancelled" || phase === "error" ? (
        <>
          <p className="hint">{t("consultation.record.hint")}</p>
          <div>
            {phase === "cancelled" && <p className="hint">{t("consultation.record.announce.cancelled")}</p>}
            {phase === "error" && snap?.failure && (
              <p className="notice" role="alert">
                {t(FAILURE_KEYS[snap.failure])}
              </p>
            )}
            {openError && phase === "idle" && (
              <p className="notice" role="alert">
                {t(openError === "invalid" ? "consultation.record.openInvalid" : "consultation.record.openFailed")}
              </p>
            )}
          </div>
          {!sttReady && (
            <p className="hint" id="record-unavailable">
              {cap.state === "checking"
                ? t("consultation.record.checking")
                : cap.state === "ready"
                  ? t("consultation.record.sttOff")
                  : t("consultation.record.sttOffWith", { status: summary(cap) })}
            </p>
          )}
          <div className="actions">
            {phase === "error" && snap?.canRetry && (
              <button type="button" className="button button-primary" onClick={() => rec.retry()} disabled={!sttReady}>
                {t("consultation.record.tryAgain")}
              </button>
            )}
            <button
              ref={startRef}
              type="button"
              className={phase === "error" && snap?.canRetry ? "button button-glass" : "button button-primary button-large"}
              onClick={() => {
                setOpenError(null);
                rec.begin();
              }}
              disabled={!sttReady}
              aria-describedby={sttReady ? undefined : "record-unavailable"}
            >
              <Mic size={20} strokeWidth={1.75} aria-hidden="true" />
              {phase === "error" && snap?.canRetry ? t("consultation.record.discardAgain") : phase === "idle" ? t("consultation.record.start") : t("consultation.record.again")}
            </button>
            {cap.state !== "checking" && !sttReady && (
              <button type="button" className="button button-glass" onClick={checkAgain}>
                {t("consultation.record.checkAgain")}
              </button>
            )}
          </div>
        </>
      ) : phase === "attesting" ? (
        // Portal: the glass card's backdrop-filter would otherwise trap this fixed overlay inside it.
        createPortal(
        <div className="sheet-backdrop">
          <div className="sheet glass-strong" role="dialog" aria-modal="true" aria-labelledby="consent-heading">
            <button type="button" className="icon-button sheet-close" aria-label={t("consultation.record.consent.close")} onClick={() => rec.reset()}>
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <p className="eyebrow">{t("consultation.record.consent.eyebrow")}</p>
            <h3 id="consent-heading" className="sheet-heading">
              {t("consultation.record.consent.heading")}
            </h3>
            <dl className="consent-facts">
              <div>
                <dt>{t("consultation.record.consent.profile")}</dt>
                <dd>
                  {profileName}
                </dd>
              </div>
              <div>
                <dt>{t("consultation.record.consent.purpose")}</dt>
                <dd>{t("consultation.record.consent.purposeValue")}</dd>
              </div>
              <div>
                <dt>{t("consultation.record.consent.destination")}</dt>
                <dd>{cloud ? t("consultation.record.consent.destinationCloud") : t("consultation.record.consent.destinationLocal")}</dd>
              </div>
              <div>
                <dt>{t("consultation.record.consent.audio")}</dt>
                <dd>{t("consultation.record.consent.audioValue")}</dd>
              </div>
              <div>
                <dt>{t("consultation.record.consent.limit")}</dt>
                <dd>{t("consultation.record.consent.limitValue")}</dd>
              </div>
            </dl>
            <div className="field">
              <label className="field-label" htmlFor="recording-language">{t("consultation.record.consent.language")}</label>
              <select id="recording-language" className="select" value={recordingLocale}
                onChange={(event) => setRecordingLocale(event.target.value as LocaleCode)}>
                {Object.entries(LOCALE_NAMES).map(([code, label]) => (
                  <option key={code} lang={LANG[code as LocaleCode]} value={code}>{label}</option>
                ))}
              </select>
              <p className="hint">{t("consultation.record.consent.languageHint")}</p>
            </div>
            <label className="switch-row">
              <span>
                <span className="row-title">{t("consultation.record.consent.keepLabel")}</span>
                <span className="row-meta">{t("consultation.record.consent.keepHint")}</span>
              </span>
              <input type="checkbox" role="switch" className="switch" checked={retain} onChange={(e) => setRetain(e.target.checked)} />
            </label>
            <p className="hint" id="record-consent-hint">
              {t("consultation.record.consent.demoNote")}
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="button button-primary button-large"
                disabled={!sttReady}
                aria-describedby="record-consent-hint"
                onClick={() => {
                  // The press itself is the all-participants attestation; nothing is preselected.
                  rec.attest(true);
                  void rec.start(recordingLocale);
                }}
              >
                <Mic size={20} strokeWidth={1.75} aria-hidden="true" />
                {t("consultation.record.consent.start")}
              </button>
              <button type="button" className="button button-ghost" onClick={() => rec.reset()}>
                {t("consultation.record.consent.notNow")}
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )
      ) : (
        <>
          <div className="record-status">
            {phase === "requesting" && <p className="record-state">{t("consultation.record.status.waiting")}</p>}
            {(phase === "listening" || phase === "paused") && (
              <>
                <p className="record-state">
                  {phase === "listening" && <span className="record-dot" aria-hidden="true" />}
                  {phase === "listening" ? t("consultation.record.status.recording") : t("consultation.record.status.paused")}
                </p>
                <div className="record-meter" style={{ "--progress": Math.min(1, elapsed / LIMIT_MS) } as React.CSSProperties}>
                  <p className="record-time">{clock(elapsed)}</p>
                  <span className="record-limit">{t("consultation.record.status.limitOf", { limit: clock(LIMIT_MS) })}</span>
                </div>
                <p className="hint">{t("consultation.record.status.left", { left: clock(LIMIT_MS - elapsed) })}</p>
              </>
            )}
            {(phase === "stopping" || phase === "transcribing" || phase === "done") && (
              <>
                <p className="record-state">{t("consultation.record.status.preparing")}</p>
                <div className="transcript-skeleton" aria-hidden="true">
                  <div className="skeleton skeleton-line" style={{ width: "92%" }} />
                  <div className="skeleton skeleton-line" style={{ width: "78%" }} />
                  <div className="skeleton skeleton-line" style={{ width: "85%" }} />
                  <div className="skeleton skeleton-line" style={{ width: "40%" }} />
                </div>
                <p className="hint">{snap?.autoStopped ? t("consultation.record.status.autoStopped") : t("consultation.record.status.takeUp")}</p>
              </>
            )}
          </div>
          <div className="actions">
            {phase === "listening" && (
              <button type="button" className="button button-glass" onClick={() => rec.pause()}>
                <Pause size={18} strokeWidth={1.75} aria-hidden="true" />
                {t("consultation.record.pause")}
              </button>
            )}
            {phase === "paused" && (
              <button type="button" className="button button-glass" onClick={() => rec.resume()}>
                <Play size={18} strokeWidth={1.75} aria-hidden="true" />
                {t("consultation.record.resume")}
              </button>
            )}
            {(phase === "listening" || phase === "paused") && (
              <button type="button" className="button button-primary button-large" onClick={() => rec.stop()}>
                <Square size={16} strokeWidth={2} aria-hidden="true" />
                {t("consultation.record.stop")}
              </button>
            )}
            <button type="button" className="button button-ghost" onClick={() => rec.cancel()} aria-label={t("consultation.record.cancelAria")}>
              {t("consultation.record.cancel")}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

const noopSubscribe = () => () => {};
