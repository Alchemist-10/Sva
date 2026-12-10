"use client";

import { useEffect, useState } from "react";
import type { MedicationProposal } from "@/lib/plan/medication";
import { readbackKey, type ReadbackLocale } from "@/lib/plan/readback";
import { useT } from "@/lib/i18n/context";
import { type Guard, IDLE, ReadAloud, type ReadAloudView } from "@/lib/voice/readaloud";
import { VOICE_LABEL } from "@/lib/voice/player";
import { LANG } from "../consultation/labels";
import { useSession } from "../ProfileProvider";

// Props carry data and a session guard only: no repository and no verification
// setters reach this component, so reading aloud cannot change a record or a check.
type Props = { proposal: MedicationProposal; revision: number; locale: ReadbackLocale; guard: Guard };

export function ReadAloudButton({ proposal, revision, locale, guard }: Props) {
  const session = useSession();
  const t = useT();
  const [view, setView] = useState<ReadAloudView>(IDLE);
  const [ra] = useState(
    () =>
      new ReadAloud({
        fetch: (...a) => fetch(...a),
        createAudio: () => new Audio(),
        createUrl: (b) => URL.createObjectURL(b),
        revokeUrl: (u) => URL.revokeObjectURL(u),
        onView: setView,
      }),
  );
  const key = readbackKey(proposal, revision);
  useEffect(() => ra.sync(key), [ra, key]);
  useEffect(() => () => ra.reset(), [ra, session.id]);

  const busy = view.state === "loading" || view.state === "playing";
  const named = proposal.name.status === "present";
  const c = view.caption;
  const status: Record<ReadAloudView["state"], string> = {
    idle: "",
    loading: t("receipt.read.loading"),
    playing: t("receipt.read.playing"),
    blocked: "",
    error: "",
  };
  return (
    <div className="readback">
      <div className="actions">
        {busy ? (
          <button type="button" className="button" onClick={() => ra.stop()}>
            {t("receipt.read.stop")}
          </button>
        ) : view.state === "blocked" ? (
          <button type="button" className="button button-primary" onClick={() => void ra.resume()}>
            {t("receipt.read.play")}
          </button>
        ) : (
          <button type="button" className="button" disabled={!named} onClick={() => void ra.play(proposal, locale, revision, session, guard)}>
            {c ? t("receipt.read.again") : t("receipt.read.readAloud")}
          </button>
        )}
        <span className="hint">{named ? t("receipt.read.hintNamed") : t("receipt.read.hintNoName")}</span>
      </div>
      {view.note && <p className="notice">{view.note}</p>}
      {view.voice && !view.stale && <p className="row-meta">{VOICE_LABEL[view.voice]}</p>}
      {c && (
        <div className={view.stale ? "readback-caption readback-stale" : "readback-caption"}>
          {view.stale && <p className="notice">{t("receipt.read.changed")}</p>}
          <p className="ayu-caption" lang={LANG[c.locale]}>
            {c.text}
          </p>
        </div>
      )}
      <p className="hint" role="status" aria-live="polite">
        {view.message || status[view.state]}
      </p>
    </div>
  );
}
