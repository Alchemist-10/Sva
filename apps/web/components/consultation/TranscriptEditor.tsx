"use client";

import type { TranscriptSegment } from "@sva/contracts";
import { useEffect, useState } from "react";
import { type ConsultationDraft, DraftConflict, type DraftStore, type StoredRevision } from "@/lib/consultation/model";
import { editSegment, sameSegments } from "@/lib/consultation/segments";
import { FollowUpReceipt } from "../receipt/FollowUpReceipt";
import { MeasurementReceipt } from "../receipt/MeasurementReceipt";
import { MedicationReceipt } from "../receipt/MedicationReceipt";
import { KeptNotes, NoteReceipt } from "../receipt/NoteReceipt";
import { formatTime, LANG, LOCALE_NAMES, retentionLabel, sourceLabel, speakerLabel } from "./labels";
import { ReviewQuestions } from "./VisitQuestions";

type Props = {
  store: DraftStore;
  draft: ConsultationDraft;
  onChanged: () => void;
  onDiscarded: () => void;
  onQuestionSaved: (draft: ConsultationDraft) => void;
};

const SPEAKERS: TranscriptSegment["speaker"][] = ["unknown", "doctor", "patient"];

export function TranscriptEditor({ store, draft, onChanged, onDiscarded, onQuestionSaved }: Props) {
  const [revs, setRevs] = useState<StoredRevision[]>([]);
  const [view, setView] = useState<number | null>(null);
  const [edit, setEdit] = useState<TranscriptSegment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [adding, setAdding] = useState<"medication" | "follow_up" | "measurement_task" | "note">("medication");
  const [notesVersion, setNotesVersion] = useState(0);

  useEffect(() => {
    let live = true;
    store.revisions(draft.profileId, draft.id).then(
      (r) => live && setRevs(r),
      () => live && setError("Couldn't load this transcript."),
    );
    return () => {
      live = false;
    };
  }, [store, draft.profileId, draft.id, draft.latestRevision]);

  const latest = revs.at(-1);
  const shown = revs.find((r) => r.revision === view) ?? latest;
  if (!latest || !shown) return <p className="hint">{error ?? "Loading transcript."}</p>;
  const lang = LANG[draft.locale];
  const current = {
    consultationId: latest.consultationId,
    profileId: latest.profileId,
    revision: latest.revision,
    source: latest.source,
    locale: latest.locale,
    segments: latest.segments,
  };

  const save = async () => {
    if (!edit) return;
    setError(null);
    const cleaned = edit.map((s) => editSegment(s, s.text, s.speaker));
    if (cleaned.some((s) => !s.text)) return setError("A paragraph is empty. Add text or keep the original wording.");
    try {
      await store.addRevision(draft.profileId, draft.id, latest.revision, cleaned);
      setEdit(null);
      setView(null);
      onChanged();
    } catch (e) {
      setError(e instanceof DraftConflict ? e.message : "Couldn't save this revision. Your edits are still here.");
    }
  };

  const discard = async () => {
    try {
      await store.discard(draft.profileId, draft.id);
      onDiscarded();
    } catch {
      setError("Couldn't discard this transcript.");
    }
  };

  return (
    <section className="section" aria-labelledby="transcript-heading">
      <h2 id="transcript-heading" className="section-heading">
        Transcript
      </h2>
      <p className="row-meta">
        {sourceLabel(draft)} · <span lang={LANG[draft.locale]}>{LOCALE_NAMES[draft.locale]}</span> · {retentionLabel(draft)}
      </p>
      <p className="row-meta">
        Revision {shown.revision} of {latest.revision}
        {shown.revision === 1 ? " · Original source" : ""} · Saved {formatTime(shown.savedAt)}
      </p>

      {edit ? (
        <ol className="segments">
          {edit.map((s, i) => (
            <li key={s.id} className="segment">
              <label className="field-label" htmlFor={`speaker-${s.id}`}>
                Paragraph {i + 1} speaker
              </label>
              <select
                id={`speaker-${s.id}`}
                className="select"
                value={s.speaker}
                onChange={(e) => setEdit(edit.map((x) => (x.id === s.id ? { ...x, speaker: e.target.value as TranscriptSegment["speaker"] } : x)))}
              >
                {SPEAKERS.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp === "unknown" ? "Unknown speaker" : sp === "doctor" ? "Doctor" : "Patient"}
                  </option>
                ))}
              </select>
              <label className="visually-hidden" htmlFor={`text-${s.id}`}>
                Paragraph {i + 1} text
              </label>
              <textarea
                id={`text-${s.id}`}
                className="textarea"
                lang={lang}
                rows={3}
                value={s.text}
                onChange={(e) => setEdit(edit.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)))}
              />
            </li>
          ))}
        </ol>
      ) : (
        <ol className="segments">
          {shown.segments.map((s) => (
            <li key={s.id} className="segment">
              <span className="segment-speaker">{speakerLabel(s)}</span>
              <p className="segment-text" lang={lang} data-segment-id={s.id}>
                {s.text}
              </p>
            </li>
          ))}
        </ol>
      )}

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      <div className="actions">
        {edit ? (
          <>
            <button type="button" className="button button-primary" onClick={() => void save()} disabled={sameSegments(edit, latest.segments)}>
              Save as revision {latest.revision + 1}
            </button>
            <button type="button" className="button" onClick={() => setEdit(null)}>
              Cancel edit
            </button>
          </>
        ) : confirmDiscard ? (
          <>
            <span className="hint" role="alert">
              Discard this transcript and all {latest.revision} revision{latest.revision === 1 ? "" : "s"}? This cannot be undone.
            </span>
            <button type="button" className="button" onClick={() => void discard()}>
              Discard
            </button>
            <button type="button" className="button" onClick={() => setConfirmDiscard(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            {shown.revision === latest.revision && (
              <button type="button" className="button button-primary" onClick={() => setEdit(latest.segments.map((s) => ({ ...s })))}>
                Edit transcript
              </button>
            )}
            <button type="button" className="button" onClick={() => setConfirmDiscard(true)}>
              Discard transcript
            </button>
          </>
        )}
      </div>

      {!edit && !confirmDiscard && shown.revision === latest.revision && draft.latestRevision === latest.revision && !!draft.questions?.length && (
        <ReviewQuestions key={latest.revision} draft={draft} revision={latest} store={store} onSaved={onQuestionSaved} />
      )}

      {shown.revision === latest.revision && (
        <>
          <fieldset className="field segmented" hidden={!!edit || confirmDiscard}>
            <legend className="field-label">Add from this transcript</legend>
            <label className="choice">
              <input type="radio" name="adding" checked={adding === "medication"} onChange={() => setAdding("medication")} /> Medication
            </label>
            <label className="choice">
              <input type="radio" name="adding" checked={adding === "follow_up"} onChange={() => setAdding("follow_up")} /> Follow-up
            </label>
            <label className="choice">
              <input type="radio" name="adding" checked={adding === "measurement_task"} onChange={() => setAdding("measurement_task")} /> Measurement task
            </label>
            <label className="choice">
              <input type="radio" name="adding" checked={adding === "note"} onChange={() => setAdding("note")} /> Note
            </label>
          </fieldset>
          <MedicationReceipt
            hidden={!!edit || confirmDiscard || adding !== "medication"}
            key={`m:${draft.id}`}
            transcript={current}
            retained={draft.retained}
            consultationAt={draft.createdAt}
            lang={lang}
          />
          <FollowUpReceipt
            hidden={!!edit || confirmDiscard || adding !== "follow_up"}
            key={`f:${draft.id}`}
            transcript={current}
            retained={draft.retained}
            consultationAt={draft.createdAt}
            lang={lang}
          />
          <MeasurementReceipt
            hidden={!!edit || confirmDiscard || adding !== "measurement_task"}
            key={`ms:${draft.id}`}
            transcript={current}
            retained={draft.retained}
            lang={lang}
          />
          <NoteReceipt
            hidden={!!edit || confirmDiscard || adding !== "note"}
            key={`n:${draft.id}`}
            transcript={current}
            retained={draft.retained}
            lang={lang}
            onKept={() => setNotesVersion((v) => v + 1)}
          />
          <KeptNotes hidden={!!edit || confirmDiscard} transcript={current} lang={lang} version={notesVersion} />
        </>
      )}

      {revs.length > 1 && !edit && (
        <>
          <h3 className="field-label">History</h3>
          <ul className="rows">
            {[...revs].reverse().map((r) => (
              <li key={r.revision} className="row">
                <button type="button" className="link-button" aria-current={r.revision === shown.revision} onClick={() => setView(r.revision)}>
                  Revision {r.revision}
                  {r.revision === 1 ? " · Original" : ""}
                </button>
                <span className="row-meta">{formatTime(r.savedAt)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
