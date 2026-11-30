"use client";

import { Activity } from "lucide-react";

import { useCallback, useEffect, useState } from "react";
import { type Observation, ObservationRejected } from "@/lib/db/observations";
import type { MeasurementTask } from "@/lib/db/plans";
import { addDays, fmtDate, localDateIn } from "@/lib/plan/dates";
import { draftObservation, fmtValue, type ObservationDraft, OTHER, UNITS } from "@/lib/plan/observation";
import { localTimeIn } from "@/lib/plan/occurrences";
import { type Session, StaleSessionError } from "@/lib/session/session";
import { useProfiles } from "./ProfileProvider";

const RECENT_DAYS = 7;

type Form = { what: string; metricOther: string; valueRaw: string; unit: string; unitOther: string; date: string; time: string; context: string };
type Data = { profileId: string; tasks: MeasurementTask[]; recent: Observation[] };

const blank = (tasks: MeasurementTask[], tz: string, now: Date): Form => ({
  what: tasks[0]?.id ?? OTHER,
  metricOther: "",
  valueRaw: "",
  unit: "",
  unitOther: "",
  date: localDateIn(now, tz),
  time: localTimeIn(now, tz),
  context: "",
});

const fmtWhen = (o: { measuredAt: string; measuredLocalDate: string }, tz: string) => `${fmtDate(o.measuredLocalDate)}, ${localTimeIn(new Date(o.measuredAt), tz)}`;

export function RecordMeasurement() {
  const { active, plans, observations, session: manager } = useProfiles();
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  // Preview of the exact entry; the id is fixed here so a repeated Save writes nothing.
  // It keeps the session it was built in and saves only for that session's profile.
  const [preview, setPreview] = useState<{ draft: ObservationDraft; id: string; s: Session } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A profile switch closes the form and preview so they cannot be saved for another profile.
  const [shownFor, setShownFor] = useState(active?.id);
  if (shownFor !== active?.id) {
    setShownFor(active?.id);
    setForm(null);
    setPreview(null);
    setIssues([]);
    setNotice(null);
    setError(null);
  }

  const load = useCallback(async () => {
    if (!plans || !observations || !active) return null;
    const [tasks, recent] = await Promise.all([plans.listMeasurementTasks(active.id), observations.list(active.id)]);
    return { profileId: active.id, tasks, recent };
  }, [plans, observations, active]);

  useEffect(() => {
    let live = true;
    load().then((d) => live && d && setData(d), () => live && setError("Couldn't read measurements."));
    return () => {
      live = false;
    };
  }, [load]);

  if (!active || !observations || !data || data.profileId !== active.id) return null;
  const tz = active.timezone;
  const since = addDays(localDateIn(new Date(), tz), -(RECENT_DAYS - 1));
  const recent = data.recent.filter((o) => o.measuredLocalDate >= since);
  const change = (p: Partial<Form>) => form && setForm({ ...form, ...p });

  const check = () => {
    if (!form) return;
    const task = data.tasks.find((x) => x.id === form.what) ?? null;
    const r = draftObservation(
      {
        metric: task ? task.metric : form.metricOther,
        taskId: task?.id ?? null,
        valueRaw: form.valueRaw,
        unit: form.unit,
        unitOther: form.unitOther,
        date: form.date,
        time: form.time,
        context: form.context,
        timeZone: tz,
      },
      new Date(),
    );
    if (r.ok) {
      setIssues([]);
      setPreview({ draft: r.draft, id: crypto.randomUUID(), s: manager.current() });
    } else setIssues(r.issues);
  };

  const save = async () => {
    if (!preview) return;
    const s = preview.s;
    try {
      const r = await manager.commit(s, (pid) => observations.record({ activeProfileId: pid, draft: preview.draft, id: preview.id, now: new Date() }));
      setError(null);
      setNotice(r.created ? "Saved as a self-reported measurement." : "Already saved. Nothing was changed.");
      setPreview(null);
      setForm(null);
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      setError(e instanceof ObservationRejected ? `Not saved: ${e.reason}. Nothing was changed.` : "Couldn't save the measurement. Nothing was saved.");
      setPreview(null);
    }
    const d = await manager.guard(s, load()).catch(() => null);
    if (d) setData(d);
  };

  const d = preview?.draft;
  return (
    <>
      <h3 className="section-heading">Recent measurements</h3>
      {recent.length === 0 ? (
        <p className="empty">No measurements in the last {RECENT_DAYS} days.</p>
      ) : (
        <ul className="rows">
          {recent.map((o) => (
            <li key={o.id} className="row">
              <span className="row-title">
                {o.metric} · {fmtValue(o)}
              </span>
              <span className="state state-off">Self-reported</span>
              <span className="row-meta">{[fmtWhen(o, tz), o.context].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
        </ul>
      )}

      {!form && !preview && (
        <p className="actions">
          <button
            type="button"
            className="button"
            onClick={() => {
              setNotice(null);
              setError(null);
              setForm(blank(data.tasks, tz, new Date()));
            }}
          >
            <Activity size={18} strokeWidth={1.75} aria-hidden="true" />
            Record a measurement
          </button>
        </p>
      )}

      {form && !preview && (
        <div className="form" role="group" aria-label="Record a measurement">
          <div className="field">
            <label className="field-label" htmlFor="obs-what">
              What did you measure?
            </label>
            <select id="obs-what" className="select" value={form.what} onChange={(e) => change({ what: e.target.value })}>
              {data.tasks.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.metric}
                </option>
              ))}
              <option value={OTHER}>Other</option>
            </select>
            {form.what === OTHER && (
              <input className="input" aria-label="What you measured" placeholder="blood pressure" value={form.metricOther} onChange={(e) => change({ metricOther: e.target.value })} />
            )}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="obs-value">
              Value
            </label>
            <input id="obs-value" className="input" inputMode="decimal" autoComplete="off" value={form.valueRaw} onChange={(e) => change({ valueRaw: e.target.value })} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="obs-unit">
              Unit
            </label>
            <select id="obs-unit" className="select" value={form.unit} onChange={(e) => change({ unit: e.target.value })}>
              <option value="">Choose a unit</option>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
              <option value={OTHER}>Other</option>
            </select>
            {form.unit === OTHER && (
              <input className="input" aria-label="Unit, exactly as shown" value={form.unitOther} onChange={(e) => change({ unitOther: e.target.value })} />
            )}
          </div>
          <div className="field">
            <span className="field-label">When was it measured? ({tz})</span>
            <span className="inline">
              <input type="date" className="input input-unit" aria-label="Date measured" value={form.date} onChange={(e) => change({ date: e.target.value })} />
              <input type="time" className="input input-unit" aria-label="Time measured" value={form.time} onChange={(e) => change({ time: e.target.value })} />
            </span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="obs-context">
              Context (optional)
            </label>
            <input id="obs-context" className="input" placeholder="fasting" value={form.context} onChange={(e) => change({ context: e.target.value })} />
          </div>
          {issues.length > 0 && (
            <ul className="problems" role="alert">
              {issues.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          <span className="inline">
            <button type="button" className="button button-primary" onClick={check}>
              Preview
            </button>
            <button type="button" className="link-button" onClick={() => setForm(null)}>
              Cancel
            </button>
          </span>
        </div>
      )}

      {d && (
        <div className="report-preview" role="group" aria-label="Check the measurement before saving">
          <p className="row-meta">Saving for {active.displayName}. Self-reported. Check the details before saving.</p>
          <dl className="receipt-fields">
            <div className="receipt-field">
              <dt>Profile</dt>
              <dd>{active.displayName}</dd>
            </div>
            <div className="receipt-field">
              <dt>What</dt>
              <dd>{d.metric}</dd>
            </div>
            <div className="receipt-field">
              <dt>Value</dt>
              <dd>{fmtValue(d)}</dd>
            </div>
            <div className="receipt-field">
              <dt>When</dt>
              <dd>
                {fmtWhen(d, tz)} ({tz})
              </dd>
            </div>
            <div className="receipt-field">
              <dt>Context</dt>
              <dd>{d.context ?? <span className="muted">Not given</span>}</dd>
            </div>
          </dl>
          <span className="inline">
            <button type="button" className="button button-primary" onClick={() => void save()}>
              Save
            </button>
            <button type="button" className="link-button" onClick={() => setPreview(null)}>
              Back to edit
            </button>
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setPreview(null);
                setForm(null);
              }}
            >
              Cancel
            </button>
          </span>
        </div>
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
      <p className="hint">Values and units are saved exactly as entered. Sva does not convert units or judge results. Kept only on this device.</p>
    </>
  );
}
