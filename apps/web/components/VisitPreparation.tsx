"use client";

import { useEffect, useState } from "react";
import { fmtDateLong, localDateIn } from "@/lib/plan/dates";
import type { VisitTaskChange } from "@/lib/plan/visitPreparation";
import { useProfiles, useSession } from "./ProfileProvider";

export function BeforeNextVisit({ nextDate }: { nextDate?: string }) {
  const { active, changeVisitTask } = useProfiles();
  const session = useSession();
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tasks = [...(active?.visitTasks ?? [])].sort((a, b) =>
    Number(a.completed) - Number(b.completed) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const save = async (change: VisitTaskChange) => {
    setError("");
    setBusy(true);
    try {
      await changeVisitTask(session, change);
      if (change.kind === "add") {
        setText("");
        setDate("");
      }
    } catch {
      if (!session.signal.aborted) setError("Couldn’t save this checklist change.");
    } finally {
      if (!session.signal.aborted) setBusy(false);
    }
  };
  return (
    <section className="card glass" aria-labelledby="before-visit-heading">
      <h2 id="before-visit-heading" className="section-heading">Before your next visit</h2>
      <p className="hint">{nextDate ? `Next follow-up reminder · ${fmtDateLong(nextDate)}` : "Add the tests, reports, or other tasks you want ready for your next visit."}</p>
      {tasks.length > 0 && <p className="row-meta">{tasks.filter((task) => task.completed).length} of {tasks.length} complete</p>}
      <ol className="visits-history before-visit-tasks">
        {tasks.map((task) => (
          <li key={task.id} className={task.completed ? "visits-history-entry visit-task-complete" : "visits-history-entry"}>
            <span className="visits-history-marker" aria-hidden="true">{task.completed ? "✓" : "·"}</span>
            <div>
              <label className="choice">
                <input type="checkbox" checked={task.completed} disabled={busy}
                  onChange={(event) => void save({ kind: "check", id: task.id, completed: event.target.checked })} />
                {task.text}
              </label>
              <span className="row-meta">{task.completed ? "Completed · " : ""}{task.dueDate ? fmtDateLong(task.dueDate) : "No due date set"}</span>
              <button type="button" className="link-button" disabled={busy} aria-label={`Remove ${task.text}`}
                onClick={() => void save({ kind: "remove", id: task.id })}>Remove</button>
            </div>
          </li>
        ))}
      </ol>
      {tasks.length >= 50 ? <p className="hint">Remove an item to add another.</p> : (
        <form className="form" onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim() || busy) return;
          void save({ kind: "add", task: { id: crypto.randomUUID(), text: text.trim(), dueDate: date || null, completed: false } });
        }}>
          <label className="field-label" htmlFor="visit-task-text">Task</label>
          <input id="visit-task-text" className="input" placeholder="Bring the lab report" maxLength={300} required
            value={text} onChange={(event) => setText(event.target.value)} />
          <label className="field-label" htmlFor="visit-task-date">Due date (optional)</label>
          <input id="visit-task-date" className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          <div className="actions"><button className="button button-primary" type="submit" disabled={busy || !text.trim()}>Add task</button></div>
        </form>
      )}
      {error && <p role="alert" className="notice">{error}</p>}
    </section>
  );
}

type LogEntry = { id: string; at: string; label: string; text: string; note?: string };

export function SinceVisit({ visitAt }: { visitAt: string }) {
  const { active, observations, symptoms } = useProfiles();
  const session = useSession();
  const [entries, setEntries] = useState<LogEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const profileId = active?.id;
  const timeZone = active?.timezone ?? "Asia/Kolkata";
  useEffect(() => {
    if (!profileId || !observations || !symptoms) return;
    let live = true;
    void Promise.all([observations.list(profileId), symptoms.list(profileId)]).then(([measurements, reports]) => {
      if (!live || session.signal.aborted) return;
      const since = Date.parse(visitAt);
      const until = Date.now();
      const logs = [
        ...measurements.map((row) => ({
          id: `m:${row.id}`, at: row.measuredAt, label: row.metric, text: `${row.valueRaw} ${row.unit}`, note: row.context ?? undefined,
        })),
        ...reports.map((row) => ({
          id: `s:${row.id}`, at: row.recordedAt, label: "Symptom", text: row.description, note: `Reported onset: ${row.onset.raw}`,
        })),
      ];
      setEntries(logs.filter((row) => Date.parse(row.at) >= since && Date.parse(row.at) <= until)
        .sort((a, b) => b.at.localeCompare(a.at)));
    }, () => { if (live && !session.signal.aborted) setFailed(true); });
    return () => { live = false; };
  }, [observations, profileId, session, symptoms, visitAt]);

  return (
    <section className="card glass visit-review-shell" aria-labelledby="since-visit-heading">
      <h2 id="since-visit-heading" className="section-heading">Since this visit</h2>
      <p className="hint">Self-reported symptoms and measurements since {fmtDateLong(localDateIn(visitAt, timeZone))}.</p>
      {failed ? <p role="alert">Couldn’t load this profile’s records.</p> : entries === null ? <p role="status">Loading records…</p>
        : entries.length === 0 ? <p>No symptoms or measurements recorded since this visit.</p> : (
          <ol className="rows">{entries.map((entry) => (
            <li className="row" key={entry.id}>
              <time className="row-meta" dateTime={entry.at}>{fmtDateLong(localDateIn(entry.at, timeZone))}</time>
              <span className="row-title">{entry.label}</span>
              <span>{entry.text}</span>
              {entry.note && <span className="row-meta">{entry.note}</span>}
            </li>
          ))}</ol>
        )}
    </section>
  );
}
