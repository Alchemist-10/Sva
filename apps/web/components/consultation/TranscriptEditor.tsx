"use client";

import type { TranscriptSegment } from "@sva/contracts";
import { ArrowLeft, ChevronDown, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { type ConsultationDraft, DraftConflict, type DraftStore, type StoredRevision } from "@/lib/consultation/model";
import { editSegment, sameSegments } from "@/lib/consultation/segments";
import { FollowUpReceipt } from "../receipt/FollowUpReceipt";
import { MeasurementReceipt } from "../receipt/MeasurementReceipt";
import { MedicationReceipt } from "../receipt/MedicationReceipt";
import { KeptNotes, NoteReceipt } from "../receipt/NoteReceipt";
import { formatTime, LANG, LOCALE_NAMES, retentionLabel, sourceLabel, speakerLabel } from "./labels";
import { ReviewQuestions } from "./VisitQuestions";
import { VisitSummary } from "./VisitSummary";

type Props = {
  store: DraftStore;
  draft: ConsultationDraft;
  profileName: string;
  onChanged: () => void;
  onDiscarded: () => void;
  onQuestionSaved: (draft: ConsultationDraft) => void;
};

type VisitPanel = "medication" | "follow_up" | "measurement_task" | "note";
const OTHER_ITEMS = [["follow_up", "Follow-up"], ["measurement_task", "Measurement task"], ["note", "Note"]] as const;

const SPEAKERS: TranscriptSegment["speaker"][] = ["unknown", "doctor", "patient"];

export function TranscriptEditor({ store, draft, profileName, onChanged, onDiscarded, onQuestionSaved }: Props) {
  const [revs, setRevs] = useState<StoredRevision[]>([]);
  const [view, setView] = useState<number | null>(null);
  const [edit, setEdit] = useState<TranscriptSegment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [panel, setPanel] = useState<VisitPanel | null>(null);
  const [sourceOpen, setSourceOpen] = useState(false);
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

  const reviewingLatest = shown.revision === latest.revision && latest.revision === draft.latestRevision;
  const changingSource = !!edit || confirmDiscard;
  const hideReview = changingSource || !reviewingLatest;
  const overview = panel === null;
  const openPanel = (next: VisitPanel | null) => {
    const opener = panel === "medication" ? "visit-open-medication" : panel === "follow_up" ? "visit-follow-up-review" : "visit-more-toggle";
    setPanel(next);
    requestAnimationFrame(() => (document.getElementById(next ? "visit-detail-heading" : opener)
      ?? document.getElementById("visit-heading"))?.focus());
  };
  const showSource = () => {
    setSourceOpen(true);
    requestAnimationFrame(() => document.getElementById("visit-source-toggle")?.focus());
  };

  return (
    <section className="visit-review" aria-label="Visit review">
      {overview ? (
        <header className="visit-heading">
          <h2 id="visit-heading" tabIndex={-1}>Visit review</h2>
          <p className="row-meta">{profileName} · {formatTime(draft.createdAt)}</p>
        </header>
      ) : (
        <div className="visit-heading" hidden={changingSource}>
          <button type="button" className="button button-ghost visit-back" onClick={() => openPanel(null)}>
            <ArrowLeft size={18} aria-hidden="true" /> Visit review
          </button>
          <h2 id="visit-detail-heading" tabIndex={-1}>
            {panel === "medication" ? "Review medicine" : OTHER_ITEMS.find(([kind]) => kind === panel)?.[1]}
          </h2>
        </div>
      )}

      {reviewingLatest && !changingSource && (
        <div hidden={!overview}>
          <VisitSummary transcript={latest} consultationAt={draft.createdAt} onShowTranscript={showSource} />
        </div>
      )}

      {reviewingLatest && !changingSource && overview && !!draft.questions?.length && (
        <ReviewQuestions key={latest.revision} draft={draft} revision={latest} store={store} onSaved={onQuestionSaved} />
      )}

      <MedicationReceipt
        hidden={hideReview || (!overview && panel !== "medication")}
        overview={overview}
        key={`m:${draft.id}`}
        transcript={current}
        retained={draft.retained}
        consultationAt={draft.createdAt}
        lang={lang}
        onReview={() => openPanel("medication")}
        onShowTranscript={showSource}
      />
      <FollowUpReceipt hidden={hideReview || (!overview && panel !== "follow_up")}
        key={`f:${draft.id}`} transcript={current} retained={draft.retained} consultationAt={draft.createdAt} lang={lang}
        overview={overview} onReview={() => openPanel("follow_up")} onShowTranscript={showSource} />
      <MeasurementReceipt hidden={hideReview || panel !== "measurement_task"}
        key={`ms:${draft.id}`} transcript={current} retained={draft.retained} lang={lang} />
      <NoteReceipt hidden={hideReview || panel !== "note"}
        key={`n:${draft.id}`} transcript={current} retained={draft.retained} lang={lang}
        onKept={() => setNotesVersion((v) => v + 1)} />
      <KeptNotes hidden={hideReview || (!overview && panel !== "note")} transcript={current} lang={lang} version={notesVersion} />

      <details className="visit-disclosure visit-source" open={sourceOpen} onToggle={(event) => setSourceOpen(event.currentTarget.open)}>
        <summary id="visit-source-toggle" className="visit-disclosure-summary">
          <span className="visit-icon-label"><FileText size={18} aria-hidden="true" /> Transcript</span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="visit-disclosure-body">
          {!reviewingLatest && (
            <button type="button" className="button button-ghost" onClick={() => setView(null)}>Back to latest revision</button>
          )}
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
          {revs.length > 1 && !edit && (
            <details className="visit-disclosure visit-history">
              <summary className="visit-disclosure-summary">Revision history <ChevronDown size={16} aria-hidden="true" /></summary>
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
            </details>
          )}
        </div>
      </details>

      {reviewingLatest && overview && !changingSource && (
        <details className="visit-disclosure visit-more">
          <summary id="visit-more-toggle" className="visit-disclosure-summary">Add another item <ChevronDown size={16} aria-hidden="true" /></summary>
          <div className="actions visit-disclosure-body">
            {OTHER_ITEMS.map(([kind, label]) => (
              <button id={`visit-open-${kind}`} key={kind} type="button" className="button" onClick={() => openPanel(kind)}>{label}</button>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
