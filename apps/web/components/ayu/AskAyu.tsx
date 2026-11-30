"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type Answer, answer, loadRecords, SUPPORTED } from "@/lib/ayu/answer";
import { askAyu, checkQuestion, commandText, MAX_QUESTION_CHARS } from "@/lib/ayu/ask";
import { type PlayerState, SpeechPlayer } from "@/lib/voice/player";
import { attachLifecycle, browserDeps, COMMAND, COMMAND_LIMIT_MS, ConsultationRecorder, type Failure } from "@/lib/voice/recorder";
import { useProfiles, useSession } from "../ProfileProvider";
import { UrgentHelp } from "./UrgentHelp";

type Props = { sttReady: boolean; ttsReady: boolean; onClose: () => void };

type Step =
  | { kind: "ready" }
  | { kind: "thinking"; question: string }
  | { kind: "answered"; question: string; answer: Exclude<Answer, { kind: "urgent" }>; offline: boolean }
  | { kind: "urgent" }
  | { kind: "error"; message: string };

const MIC_FAILURE: Record<Failure, string> = {
  denied: "Microphone access was blocked. Allow the microphone for this site in your browser's settings, or type your question.",
  no_mic: "No working microphone was found. Type your question instead.",
  unsupported: "This browser can't record audio here. Type your question instead.",
  recorder: "Recording failed and nothing was kept. Type your question instead.",
  too_large: "The recording got too large and was discarded. Try a shorter question.",
  unavailable: "Speech recognition is unavailable right now. Type your question instead.",
  no_speech: "No speech was heard. Try again or type your question.",
  too_long: "That was longer than 30 seconds and was discarded. Ask a shorter question.",
  rejected: "The voice service could not use that recording. It was discarded. Type your question instead.",
  invalid_reply: "The voice service sent an unexpected reply. Nothing was changed.",
};

const FAILED = "Ayu couldn't check that just now. Nothing was changed. Try again.";
const TOO_LONG = `Ask a shorter question (up to ${MAX_QUESTION_CHARS} characters).`;
const READ_FAILED = "Couldn't read your care plan on this device. Nothing was changed.";

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const noopSubscribe = () => () => {};

// Ask Ayu (#19): a typed or spoken question about today's doses or the next
// follow-up. Answers are read from this profile's verified records only and
// nothing here writes a record. The parent keys this by session, so a profile
// switch unmounts it, which stops capture and audio; the session signal aborts
// any request.
export function AskAyu({ sttReady, ttsReady, onClose }: Props) {
  const { active, plans, doses, session: manager } = useProfiles();
  const session = useSession();
  const [step, setStep] = useState<Step>({ kind: "ready" });
  const [text, setText] = useState("");
  const [playing, setPlaying] = useState<{ state: PlayerState; message: string }>({ state: "idle", message: "" });
  const [, setTick] = useState(0);
  const ctl = useRef<AbortController | null>(null);
  const locale = active?.locale ?? "en-IN";
  const [rec] = useState(() => {
    const deps = browserDeps();
    return deps ? new ConsultationRecorder(session, (s) => manager.isCurrent(s), locale, deps, COMMAND) : null;
  });
  const [player] = useState(
    () =>
      new SpeechPlayer({
        fetch: (...a) => fetch(...a),
        createAudio: () => new Audio(),
        createUrl: (b) => URL.createObjectURL(b),
        revokeUrl: (u) => URL.revokeObjectURL(u),
        onState: (state, message) => setPlaying({ state, message: message ?? "" }),
      }),
  );
  const snap = useSyncExternalStore(
    rec?.subscribe ?? noopSubscribe,
    () => rec?.snapshot() ?? null,
    () => null,
  );

  useEffect(() => (rec ? attachLifecycle(rec, window, document) : undefined), [rec]);
  useEffect(
    () => () => {
      player.stop();
      ctl.current?.abort();
    },
    [player],
  );

  const listening = snap?.phase === "listening";
  useEffect(() => {
    if (!listening) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [listening]);

  // Urgent help stops everything: capture, any request and any speech.
  const interrupt = () => {
    rec?.cancel();
    player.stop();
    ctl.current?.abort();
    ctl.current = null;
    setStep({ kind: "urgent" });
  };

  const run = async (question: string) => {
    if (!active || !plans || !doses) return;
    // A typed question while the mic is on replaces the spoken one; the audio is discarded.
    rec?.cancel();
    player.stop();
    ctl.current?.abort();
    const mine = new AbortController();
    ctl.current = mine;
    const live = () => ctl.current === mine && manager.isCurrent(session) && !mine.signal.aborted;
    const signal = AbortSignal.any([session.signal, mine.signal]);
    const checked = checkQuestion(question);
    if (checked.ok) setStep({ kind: "thinking", question: checked.text });
    const asked = await askAyu(question, locale, session.id, signal, { fetch: (...a) => fetch(...a) });
    if (asked.kind === "urgent") {
      if (manager.isCurrent(session)) interrupt();
      return;
    }
    if (!live()) return;
    if (asked.kind === "aborted") return;
    if (asked.kind === "invalid") return setStep(asked.reason === "empty" ? { kind: "ready" } : { kind: "error", message: TOO_LONG });
    if (asked.kind === "failed") return setStep({ kind: "error", message: FAILED });
    let a: Answer;
    try {
      const records = await loadRecords(active.id, plans, doses);
      if (!live()) return;
      a = answer(asked.result, records, active.displayName, new Date(), active.timezone);
    } catch {
      if (live()) setStep({ kind: "error", message: READ_FAILED });
      return;
    }
    if (a.kind === "urgent") return interrupt();
    ctl.current = null;
    setStep({ kind: "answered", question: checked.ok ? checked.text : question, answer: a, offline: asked.offline });
    // Started by the user's Ask or Stop press. Captions are English, so the voice is too.
    if (ttsReady) void player.speak(a.spoken, "en-IN", session.signal);
  };

  // A finished command transcript is asked once, then the recorder goes back to idle.
  useEffect(() => {
    if (!rec) return;
    return rec.subscribe((s) => {
      if (s.phase !== "done" || !s.result) return;
      const heard = commandText(s.result);
      rec.reset();
      setText(heard);
      void run(heard);
    });
  });

  if (!active) return null;

  const phase = snap?.phase ?? "idle";
  const capturing = phase === "requesting" || phase === "listening" || phase === "stopping" || phase === "transcribing";
  const speaking = playing.state === "loading" || playing.state === "playing";
  const micReady = !!rec && sttReady;
  const elapsed = rec && snap ? rec.elapsed() : 0;

  const strip =
    phase === "requesting"
      ? { label: "Allow microphone access to speak", hint: "Your browser is asking for the microphone. You can type instead." }
      : phase === "listening"
        ? { label: "Listening", hint: `${clock(elapsed)} of ${clock(COMMAND_LIMIT_MS)}. Press Stop when you have finished.` }
        : phase === "stopping" || phase === "transcribing"
          ? { label: "Thinking", hint: "Preparing your words on the local host." }
          : step.kind === "thinking"
            ? { label: "Thinking", hint: "Checking your request." }
            : speaking
              ? { label: "Ayu is speaking", hint: "The answer is shown below." }
              : step.kind === "error"
                ? { label: "Something went wrong", hint: step.message }
                : phase === "error" && snap?.failure
                  ? { label: "Couldn't hear that", hint: MIC_FAILURE[snap.failure] }
                  : { label: "Ready", hint: micReady ? "Type a question or press Speak." : "Type a question. Speaking is not available right now." };

  return (
    <section id="ask-ayu" className="section ayu-panel" aria-labelledby="ask-ayu-heading">
      <div className="ayu-panel-head">
        <h3 id="ask-ayu-heading" className="section-heading">
          Ask Ayu
        </h3>
        <button type="button" className="link-button" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="row-meta">
        Asking for <strong>{active.displayName}</strong>. Ayu reads only this profile&apos;s verified records and changes nothing.
      </p>
      {step.kind === "urgent" ? (
        <UrgentHelp onBack={() => setStep({ kind: "ready" })} />
      ) : (
        <>
          <div className="listening-strip" role="status" aria-live="polite">
            <p className="record-state">
              {phase === "listening" && <span className="record-dot" aria-hidden="true" />}
              {strip.label}
            </p>
            <p className="hint">{strip.hint}</p>
          </div>
          <div className="actions">
            {phase === "listening" ? (
              <>
                <button type="button" className="button button-primary" onClick={() => rec?.stop()}>
                  Stop
                </button>
                <button type="button" className="button" onClick={() => rec?.cancel()} aria-label="Cancel and discard the audio">
                  Cancel
                </button>
              </>
            ) : capturing ? (
              <button type="button" className="button" onClick={() => rec?.cancel()} aria-label="Cancel and discard the audio">
                Cancel
              </button>
            ) : speaking ? (
              <button type="button" className="button" onClick={() => player.stop()}>
                Stop speaking
              </button>
            ) : playing.state === "blocked" ? (
              <button type="button" className="button button-primary" onClick={() => void player.resume()}>
                Play response
              </button>
            ) : (
              <button
                type="button"
                className="button button-primary"
                disabled={!micReady}
                onClick={() => {
                  player.stop();
                  setStep({ kind: "ready" });
                  rec?.reset();
                  rec?.begin();
                  void rec?.start();
                }}
              >
                Speak
              </button>
            )}
          </div>
          <form
            className="ayu-ask"
            onSubmit={(e) => {
              e.preventDefault();
              void run(text);
            }}
          >
            <label className="field-label" htmlFor="ayu-question">
              Or type your question
            </label>
            <span className="inline">
              <input
                id="ayu-question"
                className="input"
                type="text"
                autoComplete="off"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={SUPPORTED[0]}
              />
              <button type="submit" className="button">
                Ask
              </button>
            </span>
          </form>
          {(step.kind === "thinking" || step.kind === "answered") && (
            <div className="ayu-turn">
              <p className="row-meta">You asked</p>
              <p className="segment-text">{step.question}</p>
            </div>
          )}
          {step.kind === "answered" && (
            <div className="ayu-turn">
              <p className="row-meta">Ayu</p>
              <p className="ayu-caption">{step.answer.caption}</p>
              {step.answer.kind === "today" && step.answer.lines.length > 0 && (
                <ul className="rows">
                  {step.answer.lines.map((l) => (
                    <li key={l.id} className="row">
                      <span className="row-title">{l.medicine}</span>
                      <span className="state">{l.state}</span>
                      <span className="row-meta">{l.when}</span>
                    </li>
                  ))}
                </ul>
              )}
              {step.offline && <p className="hint">The local host could not be reached, so Sva answered on this device with the same basic rules.</p>}
              {locale !== "en-IN" && <p className="hint">Ayu&apos;s answers are in English for now.</p>}
              {ttsReady && !speaking && playing.state !== "blocked" && (
                <button type="button" className="link-button" onClick={() => void player.speak(step.answer.spoken, "en-IN", session.signal)}>
                  Hear again
                </button>
              )}
              {playing.message && <p className="hint">{playing.message}</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
