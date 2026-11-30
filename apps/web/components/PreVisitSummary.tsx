"use client";

import { useState } from "react";
import { localDateIn } from "@/lib/plan/dates";
import { buildSummary, defaultRange, NONE, rangeProblem, type Summary, SUMMARY_NOTICE, summaryFileName, summaryRows, summaryText } from "@/lib/plan/summary";
import { useProfiles, useSession } from "./ProfileProvider";

// Like ExportProfile, the range and the shown summary are tied to the session they
// were made in. Switching profile starts a new session, so both are dropped and a
// summary can never be printed or downloaded under another profile.
export function PreVisitSummary() {
  const { active, exporter, session } = useProfiles();
  const s = useSession();
  const [range, setRange] = useState<{ sid: string; from: string; to: string } | null>(null);
  const [shown, setShown] = useState<{ sid: string; profileId: string; summary: Summary } | null>(null);
  const [msg, setMsg] = useState<{ sid: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!active || !exporter) return <p className="empty">Choose a profile on Today to make a summary.</p>;

  const now = new Date();
  const today = localDateIn(now, active.timezone);
  const cur = range && range.sid === s.id ? range : { sid: s.id, ...defaultRange(now, active.timezone) };
  const problem = rangeProblem(cur.from, cur.to, today);
  const open = shown && shown.sid === s.id && shown.profileId === active.id ? shown.summary : null;
  const note = msg && msg.sid === s.id ? msg.text : null;

  const change = (patch: { from?: string; to?: string }) => {
    setRange({ ...cur, ...patch });
    setShown(null);
    setMsg(null);
  };

  const make = () => {
    if (problem) return;
    const sess = session.current();
    const { from, to } = cur;
    setBusy(true);
    setMsg(null);
    session.guard(sess, exporter.build(active.id)).then(
      (data) => {
        setBusy(false);
        const tz = data.profile.timezone;
        const summary = buildSummary(summaryRows(data), { from, to, timeZone: tz, generatedAt: new Date(data.generatedAt) });
        setShown({ sid: sess.id, profileId: data.profile.id, summary });
      },
      () => {
        setBusy(false);
        if (session.isCurrent(sess)) setMsg({ sid: sess.id, text: "Couldn't read this profile's records. No summary was made." });
      },
    );
  };

  const download = (sum: Summary) => {
    const url = URL.createObjectURL(new Blob([summaryText(sum)], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = summaryFileName(sum);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setMsg({ sid: s.id, text: `Downloaded ${a.download}. The file is now outside this app; you decide where it goes and when to delete it.` });
  };

  return (
    <>
      <section className="section no-print" aria-labelledby="range-heading">
        <h2 id="range-heading" className="section-heading">
          Period
        </h2>
        <p className="hint">
          Dates for <strong>{active.displayName}</strong> in {active.timezone}. Start and end days are included.
        </p>
        <div className="inline">
          <label className="field">
            <span className="field-label">From</span>
            <input type="date" className="input" max={today} value={cur.from} onChange={(e) => change({ from: e.target.value })} />
          </label>
          <label className="field">
            <span className="field-label">To</span>
            <input type="date" className="input" max={today} value={cur.to} onChange={(e) => change({ to: e.target.value })} />
          </label>
        </div>
        {problem && (
          <p className="hint" role="alert">
            {problem}
          </p>
        )}
        <div className="actions">
          <button type="button" className="button button-primary" disabled={busy || !!problem} onClick={make}>
            Make summary
          </button>
        </div>
        {note && (
          <p className="hint" role="status">
            {note}
          </p>
        )}
      </section>
      {open && (
        <article className="summary" aria-labelledby="summary-heading">
          <h2 id="summary-heading" className="section-heading">
            Pre-visit summary: {open.profileName}
          </h2>
          <p className="notice">
            <strong>{SUMMARY_NOTICE}</strong>
          </p>
          <p className="hint">Period: {open.rangeLabel}</p>
          <p className="hint">{open.generatedLabel}</p>
          <div className="actions no-print">
            <button type="button" className="button button-primary" onClick={() => window.print()}>
              Print
            </button>
            <button type="button" className="button" onClick={() => download(open)}>
              Download
            </button>
          </div>
          <p className="hint no-print">Download saves a plain text file on this device. Nothing is sent anywhere.</p>
          {open.sections.map((sec) => (
            <section key={sec.heading} className="section summary-section">
              <h3 className="section-heading">{sec.heading}</h3>
              <p className="hint">{sec.intro}</p>
              {sec.groups.map((g) => (
                <div key={g.heading} className="summary-group">
                  <h4 className="field-label">{g.heading}</h4>
                  {g.note && <p className="hint">{g.note}</p>}
                  {g.items.length ? (
                    <ul className="rows">
                      {g.items.map((i, n) => (
                        <li key={n} className="row">
                          <span className="row-title">{i.text}</span>
                          {i.details.map((d, k) => (
                            <span key={k} className="row-meta">
                              {d}
                            </span>
                          ))}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="hint">{NONE}</p>
                  )}
                </div>
              ))}
            </section>
          ))}
        </article>
      )}
    </>
  );
}
