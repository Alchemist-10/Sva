"use client";

import { RefreshCw } from "lucide-react";
import { useHostedDemo } from "@/lib/hosting";
import { type HealthT, summary } from "@/lib/status/capability";
import { useCapability } from "@/lib/status/useCapability";
import { OfflineShellStatus } from "./OfflineShellStatus";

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
  local: "Runs on the Sva server on this computer",
  cloud: "External service, needs your separate consent",
  none: "No provider configured",
};
const LOCAL_HOSTED = "Runs on this demo's free Hugging Face server, no other service";
const ROWS: { key: "stt" | "tts" | "extraction"; title: string }[] = [
  { key: "stt", title: "Speech recognition" },
  { key: "tts", title: "Ayu's spoken replies" },
  { key: "extraction", title: "Instruction extraction" },
];

export function ServiceStatus() {
  const cap = useCapability();
  const hosted = useHostedDemo();
  const health = cap.health;
  return (
    <>
      <OfflineShellStatus />
      <section aria-labelledby="status-heading">
        <h2 id="status-heading" className="section-heading">
          Voice
        </h2>
        <p role="status" className="status-line">
          <span className={`status-dot status-${cap.state}`} aria-hidden="true" />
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
                  <span className="row-meta">{p.mode === "local" ? (hosted ? LOCAL_HOSTED : MODE_LABEL.local) : MODE_LABEL[p.mode]}</span>
                </li>
              );
            })}
          </ul>
        )}
        {cap.state !== "checking" && cap.state !== "ready" && (
          <div className="actions">
            <button type="button" className="button button-glass" onClick={cap.recheck}>
              <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
              Check again
            </button>
          </div>
        )}
      </section>
    </>
  );
}
