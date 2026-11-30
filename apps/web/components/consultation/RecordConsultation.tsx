"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { NewDraft } from "@/lib/consultation/model";
import type { LocaleCode } from "@/lib/db/profiles";
import type { Session } from "@/lib/session/session";
import { summary } from "@/lib/status/capability";
import { useCapability } from "@/lib/status/useCapability";
import {
  attachLifecycle,
  browserDeps,
  ConsultationRecorder,
  draftFromTranscript,
  type Failure,
  LIMIT_MS,
  type Phase,
  type Transcript,
} from "@/lib/voice/recorder";
import { LANG, LOCALE_NAMES } from "./labels";

type Props = {
  profileId: string;
  profileName: string;
  locale: LocaleCode;
  session: Session;
  isCurrent: (s: Session) => boolean;
  onCreate: (input: NewDraft, retain: boolean) => Promise<void>;
};

const TYPE_BELOW = "You can type the transcript below instead.";

const FAILURE_TEXT: Record<Failure, string> = {
  denied: `Microphone access was blocked. To record, allow the microphone for this site in your browser's site settings, then choose Record again. ${TYPE_BELOW}`,
  no_mic: `No working microphone was found. Check that one is connected and not in use by another app. ${TYPE_BELOW}`,
  unsupported: `This browser can't record audio here. Recording needs a recent browser on localhost or HTTPS. ${TYPE_BELOW}`,
  recorder: `Recording failed and nothing was kept. ${TYPE_BELOW}`,
  too_large: `The recording got too large and was discarded. ${TYPE_BELOW}`,
  unavailable: "Voice processing is unavailable. Your saved records are still on this device.",
  no_speech: `No speech was heard in the recording. The audio was discarded. ${TYPE_BELOW}`,
  too_long: `The recording was longer than 2 minutes and was discarded. Record a shorter clip. ${TYPE_BELOW}`,
  rejected: `The voice service could not use this recording. The audio was discarded. ${TYPE_BELOW}`,
  invalid_reply: "The voice service sent an unexpected reply. Nothing was opened.",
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

export function RecordConsultation({ profileId, profileName, locale, session, isCurrent, onCreate }: Props) {
  const [rec] = useState(() => {
    const deps = browserDeps();
    return deps ? new ConsultationRecorder(session, isCurrent, locale, deps) : null;
  });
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
      const input = draftFromTranscript(t, profileId, locale);
      if (!input) {
        rec.reset();
        setOpenError(`The transcript could not be opened. ${TYPE_BELOW}`);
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
  }, [rec, profileId, locale, retain, onCreate]);

  const sttReady = cap.stt;
  const phase = snap?.phase ?? "idle";
  const elapsed = rec && snap ? rec.elapsed() : 0;

  return (
    <section className="section record" aria-labelledby="record-heading">
      <h2 id="record-heading" className="section-heading">
        Record consultation
      </h2>
      <p className="visually-hidden" role="status">
        {ANNOUNCE[phase]}
      </p>
      {!rec ? (
        <p className="hint">{FAILURE_TEXT.unsupported}</p>
      ) : phase === "idle" || phase === "cancelled" || phase === "error" ? (
        <>
          <p className="hint">
            Records up to 2:00 from this device&apos;s microphone. The transcript is prepared on the local host after you stop and
            opens for review. Nothing is added to the care plan from here.
          </p>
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
                : `Speech recognition is not available right now, so recording is off. ${cap.state === "ready" ? "" : `${summary(cap)} `}${TYPE_BELOW}`}
            </p>
          )}
          <div className="actions">
            {phase === "error" && snap?.canRetry && (
              <button type="button" className="button button-primary" onClick={() => rec.retry()} disabled={!sttReady}>
                Try again
              </button>
            )}
            <button
              type="button"
              className={phase === "error" && snap?.canRetry ? "button" : "button button-primary"}
              onClick={() => {
                setOpenError(null);
                rec.begin();
              }}
              disabled={!sttReady}
              aria-describedby={sttReady ? undefined : "record-unavailable"}
            >
              {phase === "error" && snap?.canRetry ? "Discard and record again" : phase === "idle" ? "Record consultation" : "Record again"}
            </button>
            {cap.state !== "checking" && !sttReady && (
              <button type="button" className="button" onClick={checkAgain}>
                Check again
              </button>
            )}
          </div>
        </>
      ) : phase === "attesting" ? (
        <div className="form">
          <ul className="record-facts">
            <li>
              Profile: <strong>{profileName}</strong>. Transcript language: <span lang={LANG[locale]}>{LOCALE_NAMES[locale]}</span>.
            </li>
            <li>Purpose: an editable transcript of this consultation for you to review.</li>
            <li>Audio is sent once to the speech service on the local Docker host, not to an external service.</li>
            <li>Audio stays only in this page&apos;s memory and is discarded after transcription or when you cancel. It is never saved.</li>
            <li>Limit: 2:00 per recording. Recording stops at the limit and the transcript is prepared.</li>
          </ul>
          <label className="choice">
            <input type="checkbox" checked={snap?.attested ?? false} onChange={(e) => rec.attest(e.target.checked)} /> Everyone present
            agreed to this conversation being recorded
          </label>
          <label className="choice">
            <input type="checkbox" checked={retain} onChange={(e) => setRetain(e.target.checked)} /> Keep the transcript on this device after
            I reload or leave the page (not encrypted)
          </label>
          <p className="hint" id="record-consent-hint">
            {snap?.attested
              ? "This is a demo consent record, not legal proof."
              : "Recording stays off until you confirm that everyone agreed. The microphone is not requested before that."}
          </p>
          <div className="actions">
            <button
              type="button"
              className="button button-primary button-large"
              disabled={!snap?.attested || !sttReady}
              aria-describedby="record-consent-hint"
              onClick={() => void rec.start()}
            >
              Start recording
            </button>
            <button type="button" className="button" onClick={() => rec.reset()}>
              Cancel
            </button>
          </div>
        </div>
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
                <p className="record-time">
                  {clock(elapsed)} of {clock(LIMIT_MS)}
                </p>
                <p className="hint">{clock(LIMIT_MS - elapsed)} left. Your transcript will appear when recording ends.</p>
              </>
            )}
            {(phase === "stopping" || phase === "transcribing" || phase === "done") && (
              <>
                <p className="record-state">Preparing your transcript</p>
                <p className="hint">
                  {snap?.autoStopped ? "Recording stopped at the 2:00 limit. " : ""}
                  This can take up to 2 minutes on the local host.
                </p>
              </>
            )}
          </div>
          <div className="actions">
            {phase === "listening" && (
              <button type="button" className="button" onClick={() => rec.pause()}>
                Pause
              </button>
            )}
            {phase === "paused" && (
              <button type="button" className="button" onClick={() => rec.resume()}>
                Resume
              </button>
            )}
            {(phase === "listening" || phase === "paused") && (
              <button type="button" className="button button-primary button-large" onClick={() => rec.stop()}>
                Stop and transcribe
              </button>
            )}
            <button type="button" className="button" onClick={() => rec.cancel()} aria-label="Cancel and discard the audio">
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  );
}

const noopSubscribe = () => () => {};
