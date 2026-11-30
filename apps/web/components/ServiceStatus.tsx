"use client";

import { Health } from "@sva/contracts";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { z } from "zod";
import { AskAyu } from "./ayu/AskAyu";
import { OfflineShellStatus } from "./OfflineShellStatus";
import { useProfiles, useSession } from "./ProfileProvider";

type HealthT = z.infer<typeof Health>;
type Provider = HealthT["stt"];
type View = { kind: "checking" } | { kind: "health"; health: HealthT } | { kind: "unreachable" };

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

async function fetchHealth(signal?: AbortSignal): Promise<View> {
  try {
    const r = await fetch("/api/health", { cache: "no-store", signal });
    const parsed = Health.safeParse(await r.json());
    return parsed.success ? { kind: "health", health: parsed.data } : { kind: "unreachable" };
  } catch {
    return { kind: "unreachable" };
  }
}

export function useHealth() {
  const [view, setView] = useState<View>({ kind: "checking" });
  useEffect(() => {
    const ctl = new AbortController();
    fetchHealth(ctl.signal).then((v) => {
      if (!ctl.signal.aborted) setView(v);
    });
    return () => ctl.abort();
  }, []);
  const retry = () => {
    setView({ kind: "checking" });
    fetchHealth().then(setView);
  };
  return { view, retry };
}

function summary(view: View): string {
  if (view.kind === "checking") return "Checking the voice service.";
  if (view.kind === "unreachable") return "Voice processing is unavailable. The local voice service could not be reached.";
  if (view.health.status === "ready") return "Voice processing is ready.";
  if (view.health.status === "starting") return "Voice service is starting.";
  return "Voice processing is unavailable in this build. Your saved records are still on this device.";
}

export function ServiceStatus() {
  const { view, retry } = useHealth();
  const ready = view.kind === "health" && view.health.status === "ready";
  const sttReady = view.kind === "health" && view.health.stt.state === "ready" && view.health.stt.mode === "local";
  const ttsReady = view.kind === "health" && view.health.tts.state === "ready" && view.health.tts.mode === "local";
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
          {sttReady ? "Ask Ayu what is due today or when your next follow-up is, by voice or by typing." : summary(view)}
        </p>
        {/* Keyed by session and language: a profile switch remounts the panel, which stops capture, requests and speech. */}
        {ayuOpen && active && <AskAyu key={`${session.id}:${active.locale}`} sttReady={sttReady} ttsReady={ttsReady} onClose={() => setAyuOpen(false)} />}
      </section>

      <section className="section" aria-labelledby="status-heading">
        <h2 id="status-heading" className="section-heading">
          Voice service
        </h2>
        <p role="status" className="hint">
          {summary(view)}
        </p>
        {view.kind === "health" && (
          <ul className="rows">
            {ROWS.map(({ key, title }) => {
              const p = view.health[key];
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
        {view.kind !== "checking" && !ready && (
          <div className="actions">
            <button type="button" className="button" onClick={retry}>
              Check again
            </button>
          </div>
        )}
      </section>
    </>
  );
}
