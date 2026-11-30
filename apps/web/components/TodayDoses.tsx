"use client";

import { useCallback, useEffect, useState } from "react";
import { ReportRejected } from "@/lib/db/doses";
import type { MedicationPlan } from "@/lib/db/plans";
import { fmtDateLong } from "@/lib/plan/dates";
import { fmtMeal, fmtQty } from "@/lib/plan/format";
import { DUE_WINDOW_MIN, type DoseState, type Occurrence, todaysOccurrences } from "@/lib/plan/occurrences";
import { useProfiles } from "./ProfileProvider";

const STATE: Record<DoseState, { label: string; cls: string }> = {
  upcoming: { label: "Upcoming", cls: "state-off" },
  due: { label: "Due now", cls: "state-pending" },
  not_reported: { label: "Not reported", cls: "state-off" },
  taken: { label: "Reported taken", cls: "state-ready" },
  skipped: { label: "Reported skipped", cls: "state-off" },
};

const TICK_MS = 30_000;

// Recomputes on open, when the page returns to the foreground, and every 30 s
// while visible. Nothing runs while the app is closed (SPEC ADR-007).
function useForegroundClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && setNow(new Date());
    const id = window.setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, []);
  return now;
}

type Data = { profileId: string; plans: MedicationPlan[]; reports: Awaited<ReturnType<NonNullable<ReturnType<typeof useProfiles>["doses"]>["reports"]>>; prefs: Record<string, string> };

export function TodayDoses() {
  const { active, plans, doses } = useProfiles();
  const now = useForegroundClock();
  const [data, setData] = useState<Data | null>(null);
  const [editing, setEditing] = useState<{ key: string; time: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Inline report preview for one occurrence; nothing is written until "Save report".
  const [reporting, setReporting] = useState<{ id: string; status: "taken" | "skipped" | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // A profile switch closes any open preview or editor so it cannot reappear for another profile.
  const [shownFor, setShownFor] = useState(active?.id);
  if (shownFor !== active?.id) {
    setShownFor(active?.id);
    setReporting(null);
    setEditing(null);
    setNotice(null);
  }

  const load = useCallback(async () => {
    if (!plans || !doses || !active) return null;
    const [p, r, prefs] = await Promise.all([plans.listActive(active.id), doses.reports(active.id), doses.reminderPrefs(active.id)]);
    return { profileId: active.id, plans: p, reports: r, prefs };
  }, [plans, doses, active]);

  // Reload stored data whenever the clock ticks (open, foreground, timer).
  useEffect(() => {
    let live = true;
    load().then((d) => live && d && setData(d), () => live && setError("Couldn't read today's doses."));
    return () => {
      live = false;
    };
  }, [load, now]);

  if (!active || !data || data.profileId !== active.id || data.plans.length === 0) return null;
  const byId = new Map(data.plans.map((p) => [p.id, p]));
  const occ = todaysOccurrences(data.plans, data.reports, data.prefs, now, active.timezone);

  const save = async (o: Occurrence, time: string) => {
    if (!doses) return;
    try {
      await doses.setReminder(active.id, o.planId, o.slot, time);
      setEditing(null);
      setError(null);
      const d = await load();
      if (d) setData(d);
    } catch {
      setError("Choose a time like 09:30.");
    }
  };

  const submit = async (o: Occurrence, status: "taken" | "skipped") => {
    if (!doses) return;
    setNotice(null);
    try {
      const r = await doses.report({ activeProfileId: active.id, occurrenceId: o.id, status, now: new Date() });
      setError(null);
      setNotice(r.created ? `Saved as self-reported ${status}.` : `Already reported as ${r.report.status}. Nothing was changed.`);
    } catch (e) {
      setError(e instanceof ReportRejected ? "This dose is no longer in today's schedule for this profile. Nothing was saved." : "Couldn't save the report. Nothing was saved.");
    }
    setReporting(null);
    const d = await load().catch(() => null);
    if (d) setData(d);
  };

  const when = (o: Occurrence) => (o.medicalTime ? `At ${o.medicalTime} (from the prescription)` : fmtMeal(o.mealTiming));

  return (
    <>
      <h3 className="section-heading">Today&apos;s doses</h3>
      {occ.length === 0 ? (
        <p className="empty">No doses scheduled today.</p>
      ) : (
        <ul className="rows">
          {occ.map((o) => {
            const p = byId.get(o.planId)!;
            const key = `${o.planId}:${o.slot}`;
            return (
              <li key={o.id} className="row">
                <span className="row-title">
                  {p.nameRaw}
                  {p.strength ? ` ${fmtQty(p.strength)}` : ""} · {fmtQty(p.dose)}
                </span>
                <span className={`state ${STATE[o.state].cls}`}>{STATE[o.state].label}</span>
                <span className="row-meta">
                  {o.medicalTime ? `At ${o.medicalTime} (from the prescription)` : `${fmtMeal(o.mealTiming)} · reminder ${o.reminderTime} (${o.reminderChosen ? "your choice" : "default, change it"})`}
                </span>
                {!o.medicalTime &&
                  (editing?.key === key ? (
                    <span className="row-meta inline">
                      <input
                        type="time"
                        className="input input-unit"
                        aria-label={`Reminder time for ${p.nameRaw}`}
                        value={editing.time}
                        onChange={(e) => setEditing({ key, time: e.target.value })}
                      />
                      <button type="button" className="button" onClick={() => void save(o, editing.time)}>
                        Save reminder
                      </button>
                      <button type="button" className="link-button" onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <span className="row-meta">
                      <button type="button" className="link-button" onClick={() => setEditing({ key, time: o.reminderTime })} aria-label={`Change reminder time for ${p.nameRaw}`}>
                        Change reminder time
                      </button>
                    </span>
                  ))}
                {o.state !== "taken" &&
                  o.state !== "skipped" &&
                  (reporting?.id === o.id ? (
                    <div className="report-preview" role="group" aria-label={`Report a dose of ${p.nameRaw}`}>
                      <p className="row-meta">Self-reported. Check the details before saving.</p>
                      <dl className="receipt-fields">
                        <div className="receipt-field">
                          <dt>Profile</dt>
                          <dd>{active.displayName}</dd>
                        </div>
                        <div className="receipt-field">
                          <dt>Medicine</dt>
                          <dd>
                            {p.nameRaw}
                            {p.strength ? ` ${fmtQty(p.strength)}` : ""} · {fmtQty(p.dose)}
                          </dd>
                        </div>
                        <div className="receipt-field">
                          <dt>Time</dt>
                          <dd>{when(o)}</dd>
                        </div>
                        <div className="receipt-field">
                          <dt>Date</dt>
                          <dd>{fmtDateLong(o.date)}</dd>
                        </div>
                      </dl>
                      <fieldset className="field">
                        <legend className="field-label">What do you want to report?</legend>
                        <label className="choice">
                          <input type="radio" name={`report-${o.id}`} checked={reporting.status === "taken"} onChange={() => setReporting({ id: o.id, status: "taken" })} /> I took it
                        </label>
                        <label className="choice">
                          <input type="radio" name={`report-${o.id}`} checked={reporting.status === "skipped"} onChange={() => setReporting({ id: o.id, status: "skipped" })} /> I skipped it
                        </label>
                      </fieldset>
                      <span className="inline">
                        <button type="button" className="button button-primary" disabled={!reporting.status} onClick={() => reporting.status && void submit(o, reporting.status)}>
                          Save report
                        </button>
                        <button type="button" className="link-button" onClick={() => setReporting(null)}>
                          Cancel
                        </button>
                      </span>
                    </div>
                  ) : (
                    <span className="row-meta">
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => {
                          setNotice(null);
                          setReporting({ id: o.id, status: null });
                        }}
                        aria-label={`Report this dose of ${p.nameRaw}, ${when(o)}`}
                      >
                        Report this dose
                      </button>
                    </span>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p className="hint" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="hint" role="status">
          {notice}
        </p>
      )}
      <p className="hint">
        A dose shows as due for {DUE_WINDOW_MIN / 60} hours after its time. Reminders only appear while Sva is open; they are not alarms. A reminder time
        never changes the doctor&apos;s instruction. Reports are self-reported and kept only on this device.
      </p>
    </>
  );
}
