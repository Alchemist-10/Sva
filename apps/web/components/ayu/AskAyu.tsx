"use client";

import { Mic, SendHorizontal, Square, Volume2 } from "lucide-react";
import { AyuAvatar, type AyuState } from "./AyuAvatar";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  type Answer,
  answer,
  askCopy,
  chooseConsultation,
  type Consult,
  consultationAnswer,
  consultationsOf,
  loadRecords,
  type PendingChoice,
  type Records,
  resolveChoice,
  SUPPORTED,
} from "@/lib/ayu/answer";
import { cloudAvailable, cloudSpeechActive, cloudSpeechHeaders } from "@/lib/voice/cloudSpeech";
import { askAyu, checkQuestion, commandText, MAX_QUESTION_CHARS, typedQuestion, voiceQuestion } from "@/lib/ayu/ask";
import { isUrgent } from "@/lib/plan/urgent";
import { type PlayerState, SpeechPlayer, VOICE_LABEL, type Voice } from "@/lib/voice/player";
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

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const noopSubscribe = () => () => {};

// Ask Ayu (#19, #20): a typed or spoken question about today's doses, the next
// follow-up or what the doctor said. Answers are read from this profile's verified records only and
// nothing here writes a record. The parent keys this by session, so a profile
// switch unmounts it, which stops capture and audio; the session signal aborts
// any request.
export function AskAyu({ sttReady, ttsReady, onClose }: Props) {
  const { active, plans, doses, consultations, session: manager, voiceLocale } = useProfiles();
  const session = useSession();
  const [step, setStep] = useState<Step>({ kind: "ready" });
  const [text, setText] = useState("");
  // Ayu's "which consultation?" waits here, tied to this session and profile.
  const [pending, setPending] = useState<PendingChoice | null>(null);
  const [playing, setPlaying] = useState<{ state: PlayerState; message: string }>({ state: "idle", message: "" });
  const [voice, setVoice] = useState<Voice | null>(null);
  const [, setTick] = useState(0);
  const ctl = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  // Set when the box is edited after Speak; a late voice result then does not replace it.
  const edited = useRef(false);
  const locale = active?.locale ?? "en-IN";
  // Same opt-in as consultations: cloud only when this tab opted in and the server has a provider.
  const [rec] = useState(() => {
    const deps = browserDeps();
    return deps ? new ConsultationRecorder(session, (s) => manager.isCurrent(s), voiceLocale, deps, COMMAND, cloudSpeechActive) : null;
  });
  useEffect(() => {
    const ac = new AbortController();
    void cloudAvailable(fetch, ac.signal);
    return () => ac.abort();
  }, []);
  const [player] = useState(
    () =>
      new SpeechPlayer({
        fetch: (...a) => fetch(...a),
        createAudio: () => new Audio(),
        createUrl: (b) => URL.createObjectURL(b),
        revokeUrl: (u) => URL.revokeObjectURL(u),
        onState: (state, message) => setPlaying({ state, message: message ?? "" }),
        speechHeaders: cloudSpeechHeaders,
        preferDeviceVoice: true,
        onVoice: setVoice,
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
    setPending(null);
    setStep({ kind: "urgent" });
  };

  // Stops capture, speech and any earlier request, and returns a check that this turn is still the current one.
  const begin = () => {
    rec?.cancel();
    player.stop();
    ctl.current?.abort();
    const mine = new AbortController();
    ctl.current = mine;
    const live = () => ctl.current === mine && manager.isCurrent(session) && !mine.signal.aborted;
    return { live, signal: AbortSignal.any([session.signal, mine.signal]) };
  };

  // Reads this profile's records (read-only) and shows the answer built from them.
  const show = async (question: string, offline: boolean, live: () => boolean, make: (r: Records) => Answer) => {
    if (!active || !plans || !doses) return;
    let a: Answer;
    try {
      const records = await loadRecords(active.id, plans, doses, consultations);
      if (!live()) return;
      a = make(records);
    } catch {
      if (live()) setStep({ kind: "error", message: askCopy(locale).readFailed });
      return;
    }
    if (a.kind === "urgent") return interrupt();
    ctl.current = null;
    setPending(a.kind === "choose" ? { sessionId: session.id, profileId: active.id, options: a.options } : null);
    setStep({ kind: "answered", question, answer: a, offline });
    setVoice(null);
    // Started by the user's Ask, Stop or option press. Captions are English, so the voice is too.
    if (ttsReady) void player.speak(a.spoken, voiceLocale, session.signal);
  };

  // A tapped option, or a typed or spoken reply that names exactly one, is resolved here without any request.
  const select = (c: Consult, question: string) => {
    if (!active) return;
    const { live } = begin();
    setStep({ kind: "thinking", question });
    void show(question, false, live, (r) => {
      const now = consultationsOf(r, active.timezone, locale).find((x) => x.id === c.id);
      return now ? consultationAnswer(r, now, active.displayName, locale) : { kind: "clarify", caption: askCopy(locale).gone, spoken: askCopy(locale).gone };
    });
  };

  const run = async (question: string) => {
    if (!active || !plans || !doses) return;
    const checked = checkQuestion(question);
    const waiting = pending;
    if (checked.ok && waiting && !isUrgent(checked.text)) {
      const picked = resolveChoice(waiting, { id: session.id, profileId: active.id }, checked.text);
      if (picked) return select(picked, checked.text);
    }
    // A typed question while the mic is on replaces the spoken one; the audio is discarded.
    const { live, signal } = begin();
    if (checked.ok) setStep({ kind: "thinking", question: checked.text });
    const asked = await askAyu(question, locale, session.id, signal, { fetch: (...a) => fetch(...a) });
    if (asked.kind === "urgent") {
      if (manager.isCurrent(session)) interrupt();
      return;
    }
    if (!live()) return;
    if (asked.kind === "aborted") return;
    if (asked.kind === "invalid") return setStep(asked.reason === "empty" ? { kind: "ready" } : { kind: "error", message: askCopy(locale).tooLong(MAX_QUESTION_CHARS) });
    if (asked.kind === "failed") return setStep({ kind: "error", message: askCopy(locale).failed });
    const q = checked.ok ? checked.text : question;
    // An unclear reply to "which one?" asks again instead of dropping the question.
    const unclear = asked.result.intent === "UNSUPPORTED" && asked.result.slots.reason === "unrecognized";
    if (waiting && unclear) return void show(q, asked.offline, live, () => chooseConsultation(waiting.options, active.displayName, locale, true));
    await show(q, asked.offline, live, (r) => answer(asked.result, r, active.displayName, new Date(), active.timezone, locale, q));
  };

  // A finished command transcript is asked once, then the recorder goes back to idle.
  useEffect(() => {
    if (!rec) return;
    return rec.subscribe((s) => {
      if (s.phase !== "done" || !s.result) return;
      const heard = voiceQuestion(commandText(s.result), edited.current);
      rec.reset();
      if (heard === null) return;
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
          ? { label: "Thinking", hint: "Preparing a reply." }
          : step.kind === "thinking"
            ? { label: "Thinking", hint: "Checking your request." }
            : speaking
              ? { label: "Ayu is speaking", hint: "The answer is shown below." }
              : step.kind === "error"
                ? { label: "Something went wrong", hint: step.message }
                : phase === "error" && snap?.failure
                  ? { label: "Couldn't hear that", hint: MIC_FAILURE[snap.failure] }
                  : { label: "Ready", hint: micReady ? "Type a question or press Speak." : "Type a question. Speaking is not available right now." };

  const mood: AyuState =
    phase === "listening"
      ? "listening"
      : phase === "stopping" || phase === "transcribing" || step.kind === "thinking"
        ? "thinking"
        : speaking
          ? "speaking"
          : step.kind === "error" || phase === "error"
            ? "error"
            : step.kind === "answered"
              ? "happy"
              : "idle";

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
          <div className={listening ? "ayu-stage ayu-stage-live" : "ayu-stage"}>
            <AyuAvatar state={mood} size={88} />
            <div className="listening-strip" role="status" aria-live="polite">
              <p className="record-state">
                {listening && <Mic size={18} aria-hidden="true" />}
                {strip.label}
              </p>
              <p className="hint">{strip.hint}</p>
            </div>
            {listening && (
              <button type="button" className="button button-danger ayu-stop" onClick={() => rec?.stop()}>
                <Square size={16} aria-hidden="true" /> Stop
              </button>
            )}
          </div>
          <div className="actions">
            {capturing ? (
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
                  edited.current = false;
                  rec?.reset();
                  rec?.begin();
                  void rec?.start();
                }}
              >
                <Mic size={18} strokeWidth={1.75} aria-hidden="true" />
                Speak
              </button>
            )}
          </div>
          <form
            className="ayu-ask"
            onSubmit={(e) => {
              e.preventDefault();
              const q = typedQuestion(field.current, text);
              setText(q);
              void run(q);
            }}
          >
            <label className="field-label" htmlFor="ayu-question">
              Or type your question
            </label>
            <span className="inline">
              <input
                id="ayu-question"
                ref={field}
                className="input"
                type="text"
                autoComplete="off"
                value={text}
                onChange={(e) => {
                  edited.current = true;
                  setText(e.target.value);
                }}
                placeholder={SUPPORTED[0]}
              />
              <button type="submit" className="button button-primary">
                <SendHorizontal size={18} strokeWidth={1.75} aria-hidden="true" />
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
            <div className="ayu-turn ayu-response" role="region" aria-label="Ayu’s response">
              <div className="ayu-response-head">
                <span className="row-title"><Volume2 size={18} aria-hidden="true" /> Ayu</span>
                {ttsReady && !capturing && !speaking && playing.state !== "blocked" && (
                  <button type="button" className="link-button" onClick={() => void player.speak(step.answer.spoken, voiceLocale, session.signal)}>
                    Play again
                  </button>
                )}
              </div>
              <p className="ayu-caption" lang={locale} aria-live="polite">{ttsReady ? step.answer.spoken : step.answer.caption}</p>
              {ttsReady && step.answer.caption !== step.answer.spoken && !step.answer.spoken.startsWith(step.answer.caption) && (
                <p className="row-meta" lang={locale}>{step.answer.caption}</p>
              )}
              {step.answer.kind === "follow_up" &&
                step.answer.quotes.map((q) => (
                  <blockquote key={q} className="evidence" lang={locale}>
                    {q}
                  </blockquote>
                ))}
              {step.answer.kind === "choose" && (
                <ul className="rows">
                  {step.answer.options.map((o, i) => (
                    <li key={o.id} className="row">
                      <button type="button" className="link-button" onClick={() => select(o, o.label)}>
                        {i + 1}. {o.label}
                      </button>
                      {i === 0 && <span className="row-meta">Most recent</span>}
                    </li>
                  ))}
                </ul>
              )}
              {step.answer.kind === "consultation" && step.answer.consultationId !== "" && (
                <>
                  <h4 className="field-label">
                    <span className="state state-ready">Verified instructions</span>
                  </h4>
                  {step.answer.verified.length === 0 ? (
                    <p className="hint">None were saved from this consultation.</p>
                  ) : (
                    <ul className="rows">
                      {step.answer.verified.map((v) => (
                        <li key={v.id} className="row">
                          <span className="row-title">{v.title}</span>
                          <span className="row-meta">{v.detail}</span>
                          {v.quotes.map((q) => (
                            <blockquote key={q} className="evidence row-meta" lang={locale}>
                              {q}
                            </blockquote>
                          ))}
                        </li>
                      ))}
                    </ul>
                  )}
                  {step.answer.heard && (
                    <>
                      <h4 className="field-label">
                        <span className="state state-pending">From the transcript, not verified</span>
                      </h4>
                      <p className="hint">Exact words from lines labeled as the doctor. They were not checked against a prescription.</p>
                      {step.answer.heard.map((h, i) => (
                        <blockquote key={i} className="evidence" lang={locale}>
                          {h}
                        </blockquote>
                      ))}
                      {step.answer.more > 0 && (
                        <p className="hint">
                          {step.answer.more} more doctor line{step.answer.more === 1 ? " is" : "s are"} in the transcript.
                        </p>
                      )}
                    </>
                  )}
                </>
              )}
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
              {step.offline && <p className="hint">The Sva server could not be reached, so Sva answered on this device with the same basic rules.</p>}
              {playing.message && <p className="hint">{playing.message}</p>}
              {voice && <p className="row-meta">{VOICE_LABEL[voice]}</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
