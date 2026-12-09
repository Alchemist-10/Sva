"use client";

import { Mic, Pause, Play, Square, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useReturnFocus } from "@/lib/a11y/focusReturn";
import { processingPlace, useHostedDemo } from "@/lib/hosting";
import type { NewDraft } from "@/lib/consultation/model";
import type { LocaleCode } from "@/lib/db/profiles";
import type { Session } from "@/lib/session/session";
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

const TYPE_INSTEAD = "Choose Type or use a demo to add the transcript manually.";

const FAILURE_TEXT: Record<Failure, string> = {
  denied: `Microphone access was blocked. To record, allow the microphone for this site in your browser's site settings, then choose Record again. ${TYPE_INSTEAD}`,
  no_mic: `No working microphone was found. Check that one is connected and not in use by another app. ${TYPE_INSTEAD}`,
  unsupported: `This browser can't record audio here. Recording needs a recent browser over a secure connection. ${TYPE_INSTEAD}`,
  recorder: `Recording failed and nothing was kept. ${TYPE_INSTEAD}`,
  too_large: `The recording got too large and was discarded. ${TYPE_INSTEAD}`,
  unavailable: "Voice processing is unavailable. Your saved records are still on this device.",
  no_speech: `No speech was heard in the recording. The audio was discarded. ${TYPE_INSTEAD}`,
  too_long: `The recording was longer than 2 minutes and was discarded. Record a shorter clip. ${TYPE_INSTEAD}`,
  rejected: `Sva could not use this recording. The audio was discarded. ${TYPE_INSTEAD}`,
  invalid_reply: "Sva sent an unexpected reply. Nothing was opened.",
};

const ANNOUNCE: Record<Phase, string> = {
  idle: "",
  attesting: "Confirm that everyone agreed before recording.",
  requesting: "Waiting for microphone permission.",
  listening: "Recording.",
  paused: "Recording paused.",
  stopping: "Recording stopped. Preparing your transcript.",
  transcribing: "Preparing your transcript.",
  done: "Transcript ready.",
  cancelled: "Recording cancelled. The audio was discarded.",
  error: "Recording stopped. See the message.",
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
  const [openError, setOpenError] = useState<string | null>(null);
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
        setOpenError(`The transcript could not be opened. ${TYPE_INSTEAD}`);
        return;
      }
      try {
        await onCreate(input, retain);
        rec.reset();
      } catch {
        rec.reset();
        setOpenError("Couldn't open the transcript. Nothing was saved.");
      }
    };
    return rec.subscribe((s) => {
      if (s.phase === "done" && s.result) void open(s.result);
    });
  }, [rec, profileId, recordingLocale, retain, onCreate]);

  const hosted = useHostedDemo();
  const sttReady = cap.stt;
  const phase = snap?.phase ?? "idle";
  const captureActive = phase !== "idle" && phase !== "cancelled" && phase !== "error";
  useEffect(() => onCaptureChange(captureActive), [captureActive, onCaptureChange]);
  const startRef = useRef<HTMLButtonElement>(null);
  useReturnFocus(phase === "attesting", startRef);
  const working = phase === "stopping" || phase === "transcribing";
  useEffect(() => {
    if (!working || !hosted) return;
    const id = toast("Free demo server", {
      description: "This demo runs on a shared free CPU, so transcription can take up to a minute. A local install is faster.",
      duration: Infinity,
    });
    return () => void toast.dismiss(id);
  }, [working, hosted]);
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
          Record consultation
        </h2>
      </div>
      <p className="visually-hidden" role="status">
        {ANNOUNCE[phase]}
      </p>
      {(phase === "idle" || phase === "cancelled" || phase === "error") && (
        <button type="button" className="link-button consultation-prepare" onClick={onPrepareQuestions}>
          {questionCount ? `Questions for the doctor (${questionCount})` : "Prepare questions for the doctor"}
        </button>
      )}
      {!rec ? (
        <p className="hint">{FAILURE_TEXT.unsupported}</p>
      ) : phase === "idle" || phase === "cancelled" || phase === "error" ? (
        <>
          <p className="hint">Up to 2:00 from this device&apos;s microphone. You review the transcript before anything reaches the care plan.</p>
          <div>
            {phase === "cancelled" && <p className="hint">Recording cancelled. The audio was discarded.</p>}
            {phase === "error" && snap?.failure && (
              <p className="notice" role="alert">
                {FAILURE_TEXT[snap.failure]}
              </p>
            )}
            {openError && phase === "idle" && (
              <p className="notice" role="alert">
                {openError}
              </p>
            )}
          </div>
          {!sttReady && (
            <p className="hint" id="record-unavailable">
              {cap.state === "checking"
                ? "Checking speech recognition."
                : `Speech recognition is not available right now, so recording is off. ${cap.state === "ready" ? "" : `${summary(cap)} `}${TYPE_INSTEAD}`}
            </p>
          )}
          <div className="actions">
            {phase === "error" && snap?.canRetry && (
              <button type="button" className="button button-primary" onClick={() => rec.retry()} disabled={!sttReady}>
                Try again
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
              {phase === "error" && snap?.canRetry ? "Discard and record again" : phase === "idle" ? "Start recording" : "Record again"}
            </button>
            {cap.state !== "checking" && !sttReady && (
              <button type="button" className="button button-glass" onClick={checkAgain}>
                Check again
              </button>
            )}
          </div>
        </>
      ) : phase === "attesting" ? (
        // Portal: the glass card's backdrop-filter would otherwise trap this fixed overlay inside it.
        createPortal(
        <div className="sheet-backdrop">
          <div className="sheet glass-strong" role="dialog" aria-modal="true" aria-labelledby="consent-heading">
            <button type="button" className="icon-button sheet-close" aria-label="Cancel" onClick={() => rec.reset()}>
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <p className="eyebrow">Before recording</p>
            <h3 id="consent-heading" className="sheet-heading">
              Does everyone present agree to be recorded?
            </h3>
            <dl className="consent-facts">
              <div>
                <dt>Profile</dt>
                <dd>
                  {profileName}
                </dd>
              </div>
              <div>
                <dt>Purpose</dt>
                <dd>An editable transcript for you to review</dd>
              </div>
              <div>
                <dt>Where audio goes</dt>
                <dd>{cloud ? "Sent once to Sarvam cloud (Sarvam AI, India). Not to any other service." : `Sent once to ${processingPlace(hosted)}. Not to any other service.`}</dd>
              </div>
              <div>
                <dt>Audio</dt>
                <dd>Held in this page&apos;s memory, discarded after transcription. Never saved.</dd>
              </div>
              <div>
                <dt>Limit</dt>
                <dd>2:00, then it stops and transcribes</dd>
              </div>
            </dl>
            <div className="field">
              <label className="field-label" htmlFor="recording-language">Language spoken in this visit</label>
              <select id="recording-language" className="select" value={recordingLocale}
                onChange={(event) => setRecordingLocale(event.target.value as LocaleCode)}>
                {Object.entries(LOCALE_NAMES).map(([code, label]) => (
                  <option key={code} lang={LANG[code as LocaleCode]} value={code}>{label}</option>
                ))}
              </select>
              <p className="hint">For mixed speech, choose the main language.</p>
            </div>
            <label className="switch-row">
              <span>
                <span className="row-title">Keep the transcript on this device</span>
                <span className="row-meta">After reload or leaving the page. Not encrypted.</span>
              </span>
              <input type="checkbox" role="switch" className="switch" checked={retain} onChange={(e) => setRetain(e.target.checked)} />
            </label>
            <p className="hint" id="record-consent-hint">
              The microphone is requested only after you confirm. This is a demo consent record, not legal proof.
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
                Everyone agreed, start recording
              </button>
              <button type="button" className="button button-ghost" onClick={() => rec.reset()}>
                Not now
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )
      ) : (
        <>
          <div className="record-status">
            {phase === "requesting" && <p className="record-state">Waiting for microphone permission</p>}
            {(phase === "listening" || phase === "paused") && (
              <>
                <p className="record-state">
                  {phase === "listening" && <span className="record-dot" aria-hidden="true" />}
                  {phase === "listening" ? "Recording" : "Recording paused"}
                </p>
                <div className="record-meter" style={{ "--progress": Math.min(1, elapsed / LIMIT_MS) } as React.CSSProperties}>
                  <p className="record-time">{clock(elapsed)}</p>
                  <span className="record-limit">of {clock(LIMIT_MS)}</span>
                </div>
                <p className="hint">{clock(LIMIT_MS - elapsed)} left. Your transcript appears when recording ends.</p>
              </>
            )}
            {(phase === "stopping" || phase === "transcribing" || phase === "done") && (
              <>
                <p className="record-state">Preparing your transcript</p>
                <div className="transcript-skeleton" aria-hidden="true">
                  <div className="skeleton skeleton-line" style={{ width: "92%" }} />
                  <div className="skeleton skeleton-line" style={{ width: "78%" }} />
                  <div className="skeleton skeleton-line" style={{ width: "85%" }} />
                  <div className="skeleton skeleton-line" style={{ width: "40%" }} />
                </div>
                <p className="hint">
                  {snap?.autoStopped ? "Recording stopped at the 2:00 limit. " : ""}
                  {hosted ? "Running on a free shared server, so this can take up to a minute." : "This can take up to 2 minutes."}
                </p>
              </>
            )}
          </div>
          <div className="actions">
            {phase === "listening" && (
              <button type="button" className="button button-glass" onClick={() => rec.pause()}>
                <Pause size={18} strokeWidth={1.75} aria-hidden="true" />
                Pause
              </button>
            )}
            {phase === "paused" && (
              <button type="button" className="button button-glass" onClick={() => rec.resume()}>
                <Play size={18} strokeWidth={1.75} aria-hidden="true" />
                Resume
              </button>
            )}
            {(phase === "listening" || phase === "paused") && (
              <button type="button" className="button button-primary button-large" onClick={() => rec.stop()}>
                <Square size={16} strokeWidth={2} aria-hidden="true" />
                Stop and transcribe
              </button>
            )}
            <button type="button" className="button button-ghost" onClick={() => rec.cancel()} aria-label="Cancel and discard the audio">
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  );
}

const noopSubscribe = () => () => {};
