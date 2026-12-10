"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/shell/AppShell";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n/messages";
import { fmtDateLong, localDateIn } from "@/lib/plan/dates";
import type { VisitTaskChange } from "@/lib/plan/visitPreparation";
import { useProfiles, useSession } from "./ProfileProvider";

export function VisitsHeader() {
  const t = useT();
  return <PageHeader title={t("visit.title")} />;
}

export function BeforeNextVisit({ nextDate }: { nextDate?: string }) {
  const { active, changeVisitTask } = useProfiles();
  const session = useSession();
  const t = useT();
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | "">("");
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
      if (!session.signal.aborted) setError("visit.prep.saveError");
    } finally {
      if (!session.signal.aborted) setBusy(false);
    }
  };
  return (
    <section className="card glass" aria-labelledby="before-visit-heading">
      <h2 id="before-visit-heading" className="section-heading">{t("visit.prep.heading")}</h2>
      <p className="hint">{nextDate ? t("visit.prep.nextReminder", { date: fmtDateLong(nextDate) }) : t("visit.prep.addHint")}</p>
      {tasks.length > 0 && <p className="row-meta">{t("visit.prep.summary", { done: tasks.filter((task) => task.completed).length, total: tasks.length })}</p>}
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
              <span className="row-meta">{task.completed
                ? t("visit.prep.completedDue", { due: task.dueDate ? fmtDateLong(task.dueDate) : t("visit.prep.noDueDate") })
                : task.dueDate ? fmtDateLong(task.dueDate) : t("visit.prep.noDueDate")}</span>
              <button type="button" className="link-button" disabled={busy} aria-label={t("visit.prep.removeAria", { text: task.text })}
                onClick={() => void save({ kind: "remove", id: task.id })}>{t("visit.prep.remove")}</button>
            </div>
          </li>
        ))}
      </ol>
      {tasks.length >= 50 ? <p className="hint">{t("visit.prep.limitHint")}</p> : (
        <form className="form" onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim() || busy) return;
          void save({ kind: "add", task: { id: crypto.randomUUID(), text: text.trim(), dueDate: date || null, completed: false } });
        }}>
          <label className="field-label" htmlFor="visit-task-text">{t("visit.prep.taskLabel")}</label>
          <input id="visit-task-text" className="input" placeholder={t("visit.prep.taskPlaceholder")} maxLength={300} required
            value={text} onChange={(event) => setText(event.target.value)} />
          <label className="field-label" htmlFor="visit-task-date">{t("visit.prep.dueLabel")}</label>
          <input id="visit-task-date" className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          <div className="actions"><button className="button button-primary" type="submit" disabled={busy || !text.trim()}>{t("visit.prep.add")}</button></div>
        </form>
      )}
      {error && <p role="alert" className="notice">{t(error)}</p>}
    </section>
  );
}

type LogEntry = { id: string; at: string; label: string; text: string; note?: string };

export function SinceVisit({ visitAt }: { visitAt: string }) {
  const { active, observations, symptoms } = useProfiles();
  const session = useSession();
  const t = useT();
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
          id: `s:${row.id}`, at: row.recordedAt, label: t("visit.prep.symptom"), text: row.description, note: t("visit.prep.reportedOnset", { onset: row.onset.raw }),
        })),
      ];
      setEntries(logs.filter((row) => Date.parse(row.at) >= since && Date.parse(row.at) <= until)
        .sort((a, b) => b.at.localeCompare(a.at)));
    }, () => { if (live && !session.signal.aborted) setFailed(true); });
    return () => { live = false; };
  }, [observations, profileId, session, symptoms, visitAt, t]);

  return (
    <section className="card glass visit-review-shell" aria-labelledby="since-visit-heading">
      <h2 id="since-visit-heading" className="section-heading">{t("visit.prep.sinceHeading")}</h2>
      <p className="hint">{t("visit.prep.sinceHint", { date: fmtDateLong(localDateIn(visitAt, timeZone)) })}</p>
      {failed ? <p role="alert">{t("visit.prep.loadFailed")}</p> : entries === null ? <p role="status">{t("visit.prep.loading")}</p>
        : entries.length === 0 ? <p>{t("visit.prep.emptySince")}</p> : (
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
