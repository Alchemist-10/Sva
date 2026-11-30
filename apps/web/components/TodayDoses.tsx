"use client";

import { AlarmClock, ArrowRight, Check, CircleCheck, CircleSlash, Clock, Mic, Pill } from "lucide-react";
import Link from "next/link";

import { useCallback, useEffect, useState } from "react";
import { ReportRejected } from "@/lib/db/doses";
import type { MedicationPlan } from "@/lib/db/plans";
import { SnoozeRejected, type SnoozeMinutes } from "@/lib/db/snoozes";
import { fmtDateLong } from "@/lib/plan/dates";
import { fmtMeal, fmtQty } from "@/lib/plan/format";
import { DUE_WINDOW_MIN, type DoseSnooze, type DoseState, earlierVersionReport, localTimeIn, type Occurrence, todaysOccurrences } from "@/lib/plan/occurrences";
import { snoozeChoices, snoozeEnd } from "@/lib/plan/snooze";
import { type Session, StaleSessionError } from "@/lib/session/session";
import { AyuAvatar } from "./ayu/AyuAvatar";
import { IconInput, Sheet, Steps } from "./ui/Sheet";
import { useProfiles } from "./ProfileProvider";

const STATE: Record<DoseState, { label: string; cls: string }> = {
  upcoming: { label: "Upcoming", cls: "" },
  due: { label: "Due now", cls: "state-pending" },
  snoozed: { label: "Snoozed", cls: "" },
  not_reported: { label: "Not reported", cls: "" },
  taken: { label: "Reported taken", cls: "state-ready" },
  skipped: { label: "Reported skipped", cls: "" },
};

const PRIORITY: Record<DoseState, number> = { due: 0, snoozed: 1, upcoming: 2, not_reported: 3, taken: 4, skipped: 4 };

const TICK_MS = 30_000;
const SNOOZE_LABEL: Record<SnoozeMinutes, string> = { 15: "15 min", 30: "30 min", 60: "1 hour" };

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

type Data = { profileId: string; plans: MedicationPlan[]; reports: Awaited<ReturnType<NonNullable<ReturnType<typeof useProfiles>["doses"]>["reports"]>>; prefs: Record<string, string>; snoozes: DoseSnooze[] };

export function TodayDoses() {
  const { active, plans, doses, session: manager } = useProfiles();
  const now = useForegroundClock();
  const [data, setData] = useState<Data | null>(null);
  const [editing, setEditing] = useState<{ key: string; time: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Inline report preview for one occurrence; nothing is written until "Save report".
  // Each preview keeps the session it was opened in and saves only for that session's profile.
  const [reporting, setReporting] = useState<{ id: string; status: "taken" | "skipped" | null; review: boolean; s: Session } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Inline snooze preview for one occurrence; the choice fixes `previewedAt`, nothing is written until "Save snooze".
  const [snoozing, setSnoozing] = useState<{ id: string; minutes: SnoozeMinutes | null; previewedAt: Date | null; s: Session } | null>(null);
  // A profile switch closes any open preview or editor so it cannot reappear for another profile.
  const [shownFor, setShownFor] = useState(active?.id);
  if (shownFor !== active?.id) {
    setShownFor(active?.id);
    setReporting(null);
    setSnoozing(null);
    setEditing(null);
    setNotice(null);
  }

  const load = useCallback(async () => {
    if (!plans || !doses || !active) return null;
    const [p, r, prefs, snoozes] = await Promise.all([plans.listActive(active.id), doses.reports(active.id), doses.reminderPrefs(active.id), doses.snoozes(active.id)]);
    return { profileId: active.id, plans: p, reports: r, prefs, snoozes };
  }, [plans, doses, active]);

  // Reload stored data whenever the clock ticks (open, foreground, timer).
  useEffect(() => {
    let live = true;
    load().then((d) => live && d && setData(d), () => live && setError("Couldn't read today's doses."));
    return () => {
      live = false;
    };
  }, [load, now]);

  if (!active || !data || data.profileId !== active.id) return null;
  if (data.plans.length === 0)
    return (
      <div className="empty-state">
        <AyuAvatar state="sleeping" size={88} />
        <span className="row-title">No care plan yet</span>
        <span>Record a consultation, or open the fictional example, and verify what the doctor said.</span>
        <Link href="/consultation" className="button button-primary">
          <Mic size={18} strokeWidth={1.75} aria-hidden="true" />
          Start a consultation
        </Link>
      </div>
    );
  const byId = new Map(data.plans.map((p) => [p.id, p]));
  // Display order only: what needs attention now comes first, reported doses last; times keep their own order.
  const occ = todaysOccurrences(data.plans, data.reports, data.prefs, now, active.timezone, data.snoozes)
    .map((o, i) => ({ o, i }))
    .sort((a, b) => PRIORITY[a.o.state] - PRIORITY[b.o.state] || a.i - b.i)
    .map(({ o }) => o);
  const clock = (iso: string) => localTimeIn(new Date(iso), active.timezone);

  const save = async (o: Occurrence, time: string) => {
    if (!doses) return;
    const s = manager.current();
    try {
      await manager.commit(s, (pid) => doses.setReminder(pid, o.planId, o.slot, time));
      setEditing(null);
      setError(null);
      const d = await manager.guard(s, load());
      if (d) setData(d);
    } catch (e) {
      if (!(e instanceof StaleSessionError)) setError("Choose a time like 09:30.");
    }
  };

  const submit = async (o: Occurrence, status: "taken" | "skipped", s: Session) => {
    if (!doses) return;
    setNotice(null);
    try {
      const r = await manager.commit(s, (pid) => doses.report({ activeProfileId: pid, occurrenceId: o.id, status, now: new Date() }));
      setError(null);
      setNotice(r.created ? `Saved as self-reported ${status}.` : `Already reported as ${r.report.status}. Nothing was changed.`);
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      setError(e instanceof ReportRejected ? "This dose is no longer in today's schedule for this profile. Nothing was saved." : "Couldn't save the report. Nothing was saved.");
    }
    setReporting(null);
    const d = await manager.guard(s, load()).catch(() => null);
    if (d) setData(d);
  };

  const saveSnooze = async (o: Occurrence, minutes: SnoozeMinutes, previewedAt: Date, s: Session) => {
    if (!doses) return;
    setNotice(null);
    const until = snoozeEnd(previewedAt, minutes);
    try {
      const r = await manager.commit(s, (pid) => doses.snooze({ activeProfileId: pid, occurrenceId: o.id, minutes, until, previewedAt, now: new Date() }));
      setError(null);
      setNotice(r.created ? `Snoozed until ${clock(r.snooze.until)} today. The doctor's timing is unchanged.` : `Already snoozed until ${clock(r.snooze.until)}. Nothing was changed.`);
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      const reason = e instanceof SnoozeRejected ? e.reason : null;
      setError(
        reason === "preview expired" || reason === "snooze time does not match the preview"
          ? "That preview is out of date. Open Snooze again to see the new time. Nothing was saved."
          : reason === "snooze ends after midnight"
            ? "A snooze must end before midnight. Nothing was saved."
            : reason === "dose is already reported"
              ? "This dose is already reported. Nothing was saved."
              : reason
                ? "This dose is no longer in today's schedule for this profile. Nothing was saved."
                : "Couldn't save the snooze. Nothing was saved.",
      );
    }
    setSnoozing(null);
    const d = await manager.guard(s, load()).catch(() => null);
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
            const prior = earlierVersionReport(o, p, data.reports);
            return (
              <li key={o.id} className={`row dose dose-${o.state}`}>
                <span className="row-title dose-title">
                  <span className="dose-icon" aria-hidden="true">
                    <Pill size={18} strokeWidth={1.75} />
                  </span>
                  {p.nameRaw}
                  {p.strength ? ` ${fmtQty(p.strength)}` : ""} · {fmtQty(p.dose)}
                </span>
                <span className={`state ${prior ? "state-off" : STATE[o.state].cls}`}>
                  {prior
                    ? "Reported for the previous version"
                    : o.state === "snoozed" && o.snoozedUntil
                      ? `Snoozed until ${clock(o.snoozedUntil)}`
                      : STATE[o.state].label}
                </span>
                {prior && (
                  <span className="row-meta">
                    This medicine was corrected today. A dose of the previous version was reported {prior.status} today. Check before taking another.
                  </span>
                )}
                <span className="row-meta">
                  {o.medicalTime ? `At ${o.medicalTime} (from the prescription)` : `${fmtMeal(o.mealTiming)} · reminder ${o.reminderTime} (${o.reminderChosen ? "your choice" : "default, change it"})`}
                </span>
                <div className="dose-actions">
                  {o.state !== "taken" && o.state !== "skipped" && (
                    <button
                      type="button"
                      className={o.state === "due" ? "button button-primary button-small" : "button button-glass button-small"}
                      onClick={() => {
                        setNotice(null);
                        setSnoozing(null);
                        setReporting({ id: o.id, status: null, review: false, s: manager.current() });
                      }}
                      aria-label={`Report this dose of ${p.nameRaw}, ${when(o)}`}
                    >
                      <CircleCheck size={16} strokeWidth={1.75} aria-hidden="true" />
                      Report
                    </button>
                  )}
                  {(o.state === "due" || o.state === "upcoming" || o.state === "snoozed") && (
                    <button
                      type="button"
                      className="button button-ghost button-small"
                      onClick={() => {
                        setNotice(null);
                        setReporting(null);
                        setSnoozing({ id: o.id, minutes: null, previewedAt: null, s: manager.current() });
                      }}
                      aria-label={`Snooze the reminder for ${p.nameRaw}, ${when(o)}`}
                    >
                      <AlarmClock size={16} strokeWidth={1.75} aria-hidden="true" />
                      Snooze
                    </button>
                  )}
                  {!o.medicalTime && editing?.key !== key && o.state !== "taken" && o.state !== "skipped" && (
                    <button
                      type="button"
                      className="button button-ghost button-small"
                      onClick={() => setEditing({ key, time: o.reminderTime })}
                      aria-label={`Change reminder time for ${p.nameRaw}`}
                    >
                      <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
                      Reminder time
                    </button>
                  )}
                </div>
                {!o.medicalTime && editing?.key === key && (
                  <span className="row-meta inline">
                    <IconInput icon={<Clock size={18} strokeWidth={1.75} />}>
                      <input
                        type="time"
                        className="input"
                        aria-label={`Reminder time for ${p.nameRaw}`}
                        value={editing.time}
                        onChange={(e) => setEditing({ key, time: e.target.value })}
                      />
                    </IconInput>
                    <button type="button" className="button button-primary button-small" onClick={() => void save(o, editing.time)}>
                      Save
                    </button>
                    <button type="button" className="button button-ghost button-small" onClick={() => setEditing(null)}>
                      Cancel
                    </button>
                  </span>
                )}
                {snoozing?.id === o.id && (
                  <Sheet title="Snooze this reminder" icon={<AlarmClock size={20} strokeWidth={1.75} />} onClose={() => setSnoozing(null)}>
                    <div className="form" role="group" aria-label={`Snooze the reminder for ${p.nameRaw}`}>
                      <div className="dose-summary">
                        <span className="dose-icon" aria-hidden="true">
                          <Pill size={18} strokeWidth={1.75} />
                        </span>
                        <span>
                          <span className="row-title">
                            {p.nameRaw}
                {p.strength ? ` ${fmtQty(p.strength)}` : ""} · {fmtQty(p.dose)}
                          </span>
                          <span className="row-meta">Doctor&apos;s timing stays: {when(o)}</span>
                        </span>
                      </div>
                      {snoozeChoices(now, active.timezone).length === 0 ? (
                        <p className="hint">No snooze fits before midnight.</p>
                      ) : (
                        <>
                          <p className="step-question">Remind me again in</p>
                          <div className="chip-row" role="radiogroup" aria-label="Remind me again in">
                            {snoozeChoices(now, active.timezone).map((m) => (
                              <button
                                key={m}
                                type="button"
                                role="radio"
                                aria-checked={snoozing.minutes === m}
                                className="chip"
                                onClick={() => setSnoozing({ ...snoozing, minutes: m, previewedAt: new Date() })}
                              >
                                {SNOOZE_LABEL[m]}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                      {snoozing.minutes && snoozing.previewedAt && (
                        <p className="big-figure" role="status">
                          <span className="figure">{clock(snoozeEnd(snoozing.previewedAt, snoozing.minutes))}</span>
                          <span className="row-meta">New reminder time today</span>
                        </p>
                      )}
                      <div className="sheet-actions">
                        <button
                          type="button"
                          className="button button-primary button-large"
                          disabled={!snoozing.minutes || !snoozing.previewedAt}
                          onClick={() => snoozing.minutes && snoozing.previewedAt && void saveSnooze(o, snoozing.minutes, snoozing.previewedAt, snoozing.s)}
                        >
                          <Check size={18} strokeWidth={2} aria-hidden="true" />
                          Save snooze
                        </button>
                      </div>
                    </div>
                  </Sheet>
                )}
                {reporting?.id === o.id && (
                  <Sheet title={reporting.review ? "Check and save" : "Report a dose"} icon={<CircleCheck size={20} strokeWidth={1.75} />} onClose={() => setReporting(null)}>
                    <Steps at={reporting.review ? 2 : 1} of={2} />
                    {!reporting.review ? (
                      <div className="form">
                        <div className="dose-summary">
                          <span className="dose-icon" aria-hidden="true">
                            <Pill size={18} strokeWidth={1.75} />
                          </span>
                          <span>
                            <span className="row-title">
                              {p.nameRaw}
                              {p.strength ? ` ${fmtQty(p.strength)}` : ""} · {fmtQty(p.dose)}
                            </span>
                            <span className="row-meta">{when(o)}</span>
                          </span>
                        </div>
                        <p className="step-question">What happened with this dose?</p>
                        <div className="option-grid option-grid-2" role="radiogroup" aria-label="What do you want to report?">
                          <button type="button" role="radio" aria-checked={reporting.status === "taken"} className="option-tile" onClick={() => setReporting({ ...reporting, status: "taken" })}>
                            <CircleCheck size={22} strokeWidth={1.75} aria-hidden="true" />
                            <span>I took it</span>
                          </button>
                          <button type="button" role="radio" aria-checked={reporting.status === "skipped"} className="option-tile" onClick={() => setReporting({ ...reporting, status: "skipped" })}>
                            <CircleSlash size={22} strokeWidth={1.75} aria-hidden="true" />
                            <span>I skipped it</span>
                          </button>
                        </div>
                        <div className="sheet-actions">
                          <button type="button" className="button button-primary button-large" disabled={!reporting.status} onClick={() => setReporting({ ...reporting, review: true })}>
                            Next
                            <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="form" role="group" aria-label={`Report a dose of ${p.nameRaw}`}>
                        <p className="big-figure">
                          <span className="figure">{reporting.status === "taken" ? "Taken" : "Skipped"}</span>
                          <span className="row-meta">Self-reported</span>
                        </p>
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
                        <div className="sheet-actions sheet-actions-row">
                          <button type="button" className="button button-ghost" onClick={() => setReporting({ ...reporting, review: false })}>
                            Back
                          </button>
                          <button
                            type="button"
                            className="button button-primary button-large"
                            onClick={() => reporting.status && void submit(o, reporting.status, reporting.s)}
                          >
                            <Check size={18} strokeWidth={2} aria-hidden="true" />
                            Save report
                          </button>
                        </div>
                      </div>
                    )}
                  </Sheet>
                )}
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
      <p className="hint fine-print">
        A dose shows as due for {DUE_WINDOW_MIN / 60} hours after its time. Reminders only appear while Sva is open; they are not alarms. A reminder time
        or snooze never changes the doctor&apos;s instruction. Reports are self-reported and kept only on this device.
      </p>
    </>
  );
}
