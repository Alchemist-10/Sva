"use client";

import { useRef, useState } from "react";
import { useReturnFocus } from "@/lib/a11y/focusReturn";
import { EXPORT_STORES, type ExportStore, exportFileName, type ProfileExport } from "@/lib/db/export";
import { useProfiles, useSession } from "./ProfileProvider";

export const LABELS: Record<ExportStore, string> = {
  consultations: "Kept consultation transcripts",
  transcriptRevisions: "Transcript versions",
  consents: "Consents to keep a transcript",
  candidates: "Reviewed care plan items",
  medicationPlans: "Verified medicines",
  followUps: "Follow-up reminders",
  measurementTasks: "Measurement tasks",
  doseReports: "Dose reports",
  reminderPrefs: "Reminder times",
  snoozes: "Snoozed reminders",
  observations: "Measurements you recorded",
  symptoms: "Symptoms you recorded",
  sharing: "Family sharing settings",
};

// The preview is tied to the session it was built in. Switching profile starts a
// new session, so an open preview closes and can never download another profile.
export function ExportProfile() {
  const { active, exporter, session } = useProfiles();
  const s = useSession();
  const [preview, setPreview] = useState<{ sid: string; data: ProfileExport } | null>(null);
  const [msg, setMsg] = useState<{ sid: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const startRef = useRef<HTMLButtonElement>(null);
  useReturnFocus(preview?.sid === s.id && preview.data.profile.id === active?.id, startRef);
  if (!active || !exporter) return null;
  const open = preview && preview.sid === s.id && preview.data.profile.id === active.id ? preview.data : null;
  const note = msg && msg.sid === s.id ? msg.text : null;

  const start = () => {
    const cur = session.current();
    setBusy(true);
    setMsg(null);
    session.guard(cur, exporter.build(active.id)).then(
      (data) => {
        setBusy(false);
        setPreview({ sid: cur.id, data });
      },
      () => {
        setBusy(false);
        if (session.isCurrent(cur)) setMsg({ sid: cur.id, text: "Couldn't read this profile's records. Nothing was exported." });
      },
    );
  };

  const download = (data: ProfileExport) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFileName(data.profile, new Date(data.generatedAt));
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setPreview(null);
    setMsg({ sid: s.id, text: `Downloaded ${a.download}. The file is now outside this app; you decide where it goes and when to delete it.` });
  };

  return (
    <section className="section" aria-labelledby="export-heading">
      <h2 id="export-heading" className="section-heading">
        Export
      </h2>
      {!open && (
        <>
          <p className="hint">Download this profile&apos;s saved records as a JSON file. You will see what is included first.</p>
          <div className="actions">
            <button ref={startRef} type="button" className="button" disabled={busy} onClick={start}>
              Export this profile
            </button>
          </div>
        </>
      )}
      {open && (
        <>
          <p className="empty">
            <strong>{open.profile.displayName}</strong> · Only {open.profile.displayName}&apos;s records
          </p>
          <ul className="rows">
            {EXPORT_STORES.map(({ store }) => (
              <li key={store} className="row">
                <span>{LABELS[store]}</span>
                <span className="row-title">{open.counts[store]}</span>
              </li>
            ))}
          </ul>
          <p className="hint">Not included: other profiles, transcripts you did not keep, audio (never stored).</p>
          <p className="hint">Fictional sample data. Not medical records. The file is not encrypted.</p>
          <div className="actions">
            <button type="button" className="button button-primary" onClick={() => download(open)}>
              Download JSON
            </button>
            <button type="button" className="button" onClick={() => setPreview(null)}>
              Cancel
            </button>
          </div>
        </>
      )}
      {note && (
        <p className="hint" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
