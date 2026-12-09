"use client";

import type { TranscriptRevision } from "@sva/contracts";
import { useEffect, useState } from "react";
import { summarizeVisit, type VisitSummaryGroup } from "@/lib/consultation/visitSummary";
import { useCapability } from "@/lib/status/useCapability";
import { useProfiles, useSession } from "../ProfileProvider";
import { LANG, speakerLabel } from "./labels";

type Props = { transcript: TranscriptRevision; consultationAt: string; onShowTranscript: () => void };

export function VisitSummary({ transcript, consultationAt, onShowTranscript }: Props) {
  const { active } = useProfiles();
  const session = useSession();
  const canExtract = useCapability().extraction;
  const timezone = active?.timezone ?? "Asia/Kolkata";
  const [result, setResult] = useState<{ transcript: TranscriptRevision; session: typeof session; groups: VisitSummaryGroup[] | null } | null>(null);
  const current = result?.transcript === transcript && result.session === session ? result : null;

  useEffect(() => {
    if (!canExtract) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, session.signal]);
    const start = setTimeout(() => {
      void summarizeVisit(transcript, { consultationAt, timezone, sessionId: crypto.randomUUID(), signal }).then(
        (groups) => { if (!signal.aborted) setResult({ transcript, session, groups }); },
        () => { if (!signal.aborted) setResult({ transcript, session, groups: null }); },
      );
    }, 0);
    return () => {
      clearTimeout(start);
      controller.abort();
    };
  }, [canExtract, consultationAt, timezone, session, transcript]);

  return (
    <section aria-labelledby="visit-summary-title">
      <h3 id="visit-summary-title" className="visit-label">Visit summary</h3>
      {current?.groups?.length ? (
        <>
          <dl className="visit-summary-quotes">
            {current.groups.map(({ label, quotes }) => (
              <div key={label}>
                <dt className="row-title">{label}</dt>
                {quotes.map(({ text, speaker, attributionSource, segmentId }) => (
                  <dd key={segmentId + text}>
                    <q lang={LANG[transcript.locale]}>{text}</q>
                    <span className="row-meta">{speakerLabel({ speaker, attributionSource })}</span>
                    {speaker === "unknown" && <span className="visit-attribution">Confirm who said this before saving</span>}
                  </dd>
                ))}
              </div>
            ))}
          </dl>
          <button type="button" className="link-button visit-source-link" onClick={onShowTranscript}>Open transcript</button>
        </>
      ) : (
        <p className="hint" role="status">
          {current?.groups ? "No clear highlights found." : !canExtract || current
            ? "The summary is unavailable. You can still open the transcript."
            : "Finding key quotes…"}
        </p>
      )}
    </section>
  );
}
