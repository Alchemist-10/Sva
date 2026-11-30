"use client";

import Link from "next/link";
import { useState } from "react";
import { type HealthT, summary } from "@/lib/status/capability";
import { useCapability } from "@/lib/status/useCapability";
import { AskAyu } from "./ayu/AskAyu";
import { OfflineShellStatus } from "./OfflineShellStatus";
import { useProfiles, useSession } from "./ProfileProvider";

type Provider = HealthT["stt"];

const STATE_LABEL: Record<Provider["state"], string> = {
  ready: "Ready",
  starting: "Starting",
  unavailable: "Not available",
  disabled: "Off",
};
const STATE_CLASS: Record<Provider["state"], string> = {
  ready: "state state-ready",
  starting: "state state-pending",
  unavailable: "state state-off",
  disabled: "state state-off",
};
const MODE_LABEL: Record<Provider["mode"], string> = {
  local: "Local processing on the Docker host",
  cloud: "External service, needs your separate consent",
  none: "No provider configured",
};
const ROWS: { key: "stt" | "tts" | "extraction"; title: string }[] = [
  { key: "stt", title: "Speech recognition" },
  { key: "tts", title: "Ayu's spoken replies" },
  { key: "extraction", title: "Instruction extraction" },
];

export function ServiceStatus() {
  const cap = useCapability();
  const ready = cap.state === "ready";
  const sttReady = cap.stt;
  const ttsReady = cap.tts;
  const health = cap.health;
  const { active } = useProfiles();
  const session = useSession();
  const [ayuOpen, setAyuOpen] = useState(false);
  return (
    <>
      <OfflineShellStatus />
      <section className="section" aria-labelledby="start-heading">
        <h2 id="start-heading" className="section-heading">
          Start
        </h2>
        <div className="actions">
          {/* Consultation recording needs local speech recognition. Ask Ayu (#19) always offers typing, with an on-device fallback. */}
          {sttReady ? (
            <Link href="/consultation" className="button button-primary button-link">
              Start a consultation
            </Link>
          ) : (
            <button type="button" className="button button-primary" disabled aria-describedby="start-hint">
              Start a consultation
            </button>
          )}
          <button
            type="button"
            className="button"
            disabled={!active}
            aria-expanded={ayuOpen}
            aria-controls="ask-ayu"
            aria-describedby="start-hint"
            onClick={() => setAyuOpen((o) => !o)}
          >
            Talk to Ayu
          </button>
        </div>
        <p id="start-hint" className="hint">
          {sttReady ? "Ask Ayu what is due today or when your next follow-up is, by voice or by typing." : summary(cap)}
        </p>
        {/* Keyed by session and language: a profile switch remounts the panel, which stops capture, requests and speech. */}
        {ayuOpen && active && <AskAyu key={`${session.id}:${active.locale}`} sttReady={sttReady} ttsReady={ttsReady} onClose={() => setAyuOpen(false)} />}
      </section>

      <section className="section" aria-labelledby="status-heading">
        <h2 id="status-heading" className="section-heading">
          Voice service
        </h2>
        <p role="status" className="hint">
          {summary(cap)}
        </p>
        {health && (
          <ul className="rows">
            {ROWS.map(({ key, title }) => {
              const p = health[key];
              return (
                <li key={key} className="row">
                  <span className="row-title">{title}</span>
                  <span className={STATE_CLASS[p.state]}>{STATE_LABEL[p.state]}</span>
                  <span className="row-meta">
                    {MODE_LABEL[p.mode]} · {p.provider}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {cap.state !== "checking" && !ready && (
          <div className="actions">
            <button type="button" className="button" onClick={cap.recheck}>
              Check again
            </button>
          </div>
        )}
      </section>
    </>
  );
}
