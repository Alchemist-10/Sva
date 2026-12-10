"use client";

import type { TranscriptSegment } from "@sva/contracts";
import { ArrowLeft, ArrowRight, ChevronDown, ClipboardCheck, FileText } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { type ConsultationDraft, DraftConflict, type DraftStore, type StoredRevision } from "@/lib/consultation/model";
import { editSegment, sameSegments } from "@/lib/consultation/segments";
import { useLocale, useT } from "@/lib/i18n/context";
import { FollowUpReceipt } from "../receipt/FollowUpReceipt";
import { MeasurementReceipt } from "../receipt/MeasurementReceipt";
import { MedicationReceipt } from "../receipt/MedicationReceipt";
import { KeptNotes, NoteReceipt } from "../receipt/NoteReceipt";
import { selectionIn } from "../receipt/selection";
import { formatTime, LANG, LOCALE_NAMES, retentionLabel, sourceLabel, speakerLabel } from "./labels";
import { ReviewQuestions } from "./VisitQuestions";
import { VisitSummary } from "./VisitSummary";
import { useProfiles, useSession } from "../ProfileProvider";

type Props = {
  store: DraftStore;
  draft: ConsultationDraft;
  profileName: string;
  onChanged: () => void;
  onDiscarded: () => void;
  onQuestionSaved: (draft: ConsultationDraft) => void;
};

type VisitPanel = "medication" | "follow_up" | "measurement_task" | "note";
const OTHER_ITEMS = [
  ["follow_up", "consultation.item.followUp"], ["measurement_task", "consultation.item.measurement"], ["note", "consultation.item.note"],
] as const;

const SPEAKERS: TranscriptSegment["speaker"][] = ["unknown", "doctor", "patient"];

export function TranscriptEditor({ store, draft, profileName, onChanged, onDiscarded, onQuestionSaved }: Props) {
  const { plans, changeVisitTask } = useProfiles();
  const session = useSession();
  const [revs, setRevs] = useState<StoredRevision[]>([]);
  const [view, setView] = useState<number | null>(null);
  const [edit, setEdit] = useState<TranscriptSegment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [panel, setPanel] = useState<VisitPanel | null>(null);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [notesVersion, setNotesVersion] = useState(0);
  const [taskMessage, setTaskMessage] = useState<"" | "select" | "added" | "failed">("");
  const [savingTask, setSavingTask] = useState(false);
  const [medicinePendingRevision, setMedicinePendingRevision] = useState<number | null>(null);
  const [followUpPendingRevision, setFollowUpPendingRevision] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ revision: number; consultationId: string; medicine: boolean; followUp: boolean } | null>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const returnToReviewButton = useRef(false);
  const { id: consultationId, profileId, latestRevision } = draft;
  const t = useT();
  const uiLocale = useLocale();

  useEffect(() => {
    if (!plans) return;
    let live = true;
    const hadSameSource = (record: { consultationId: string; transcriptRevision: number }) =>
      record.consultationId === consultationId && record.transcriptRevision === latestRevision;
    Promise.all([plans.listActive(profileId), plans.listFollowUps(profileId)]).then(
      ([medicines, followUps]) => {
        if (live && !session.signal.aborted) setSaved({
          revision: latestRevision, consultationId, medicine: medicines.some(hadSameSource), followUp: followUps.some(hadSameSource),
        });
      },
      () => { if (live && !session.signal.aborted) setSaved(null); },
    );
    return () => { live = false; };
  }, [plans, consultationId, profileId, latestRevision, session]);

  const reportMedicine = useCallback((revision: number, pending: boolean) => setMedicinePendingRevision(pending ? revision : null), []);
  const reportFollowUp = useCallback((revision: number, pending: boolean) => setFollowUpPendingRevision(pending ? revision : null), []);

  useEffect(() => {
    let live = true;
    store.revisions(draft.profileId, draft.id).then(
      (r) => live && setRevs(r),
      () => live && setError(t("consultation.error.load")),
    );
    return () => {
      live = false;
    };
  }, [store, draft.profileId, draft.id, draft.latestRevision, t]);

  const latest = revs.at(-1);
  const shown = revs.find((r) => r.revision === view) ?? latest;
  if (!latest || !shown) return <p className="hint">{error ?? t("consultation.transcript.loading")}</p>;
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
    if (cleaned.some((s) => !s.text)) return setError(t("consultation.error.emptyParagraph"));
    try {
      await store.addRevision(draft.profileId, draft.id, latest.revision, cleaned);
      setEdit(null);
      setView(null);
      onChanged();
    } catch (e) {
      setError(e instanceof DraftConflict ? e.message : t("consultation.error.save"));
    }
  };

  const discard = async () => {
    try {
      await store.discard(draft.profileId, draft.id);
      onDiscarded();
    } catch {
      setError(t("consultation.error.discard"));
    }
  };

  const reviewingLatest = shown.revision === latest.revision && latest.revision === draft.latestRevision;
  const changingSource = !!edit || confirmDiscard;
  const hideReview = changingSource || !reviewingLatest;
  const overview = panel === null;
  const savedHere = saved?.revision === latest.revision && saved.consultationId === draft.id ? saved : null;
  const medicinePending = medicinePendingRevision === latest.revision && !savedHere?.medicine;
  const followUpPending = followUpPendingRevision === latest.revision && !savedHere?.followUp;
  const reviewCount = Number(medicinePending) + Number(followUpPending);
  const openPanel = (next: VisitPanel | null) => {
    const opener = panel === "medication" ? "visit-open-medication" : panel === "follow_up" ? "visit-follow-up-review" : "visit-more-toggle";
    setPanel(next);
    requestAnimationFrame(() => {
      const target = next ? document.getElementById("visit-detail-heading")
        : (returnToReviewButton.current ? reviewButton.current : null) ?? document.getElementById(opener);
      if (!next) returnToReviewButton.current = false;
      (target ?? document.getElementById("visit-heading"))?.focus();
    });
  };
  const showSource = () => {
    setSourceOpen(true);
    requestAnimationFrame(() => document.getElementById("visit-source-toggle")?.focus());
  };
  const addSelectedTask = async () => {
    const picked = selectionIn(current);
    const speaker = current.segments.find((segment) => segment.id === picked?.segmentId)?.speaker;
    if (!picked || speaker !== "doctor" || picked.quote.length > 300) {
      setTaskMessage("select");
      return;
    }
    setSavingTask(true);
    try {
      await changeVisitTask(session, { kind: "add", task: {
        id: crypto.randomUUID(), text: picked.quote, dueDate: null, completed: false,
      } });
      if (!session.signal.aborted) setTaskMessage("added");
    } catch {
      if (!session.signal.aborted) setTaskMessage("failed");
    } finally {
      if (!session.signal.aborted) setSavingTask(false);
    }
  };

  return (
    <section className="visit-review" aria-label={t("consultation.review.title")}>
      {overview ? (
        <header className="visit-heading">
          <h2 id="visit-heading" tabIndex={-1}>{t("consultation.review.title")}</h2>
          <p className="row-meta">{profileName} · {formatTime(draft.createdAt, uiLocale)}</p>
        </header>
      ) : (
        <div className="visit-heading" hidden={changingSource}>
          <button type="button" className="button button-ghost visit-back" onClick={() => openPanel(null)}>
            <ArrowLeft size={18} aria-hidden="true" /> {t("consultation.review.title")}
          </button>
          <h2 id="visit-detail-heading" tabIndex={-1}>
            {panel === "medication" ? t("consultation.review.medicine") : t(OTHER_ITEMS.find(([kind]) => kind === panel)![1])}
          </h2>
          {panel === "medication" && followUpPending && (
            <button type="button" className="link-button visit-secondary-action" onClick={() => openPanel("follow_up")}>
              {t("consultation.review.followUpNext")} <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {!hideReview && overview && reviewCount > 0 && (
        <div className="visit-review-action">
          <div className="visit-icon-label">
            <ClipboardCheck size={21} aria-hidden="true" />
            <div>
              <p className="row-title">{t("consultation.review.needed")}</p>
              <p className="row-meta">{[medicinePending && t("consultation.item.medicine"), followUpPending && t("consultation.item.followUp")].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          <button ref={reviewButton} type="button" className="button button-primary" onClick={() => {
            returnToReviewButton.current = true;
            openPanel(medicinePending ? "medication" : "follow_up");
          }}>
            {t("consultation.review.count", { count: reviewCount })} <ArrowRight size={17} aria-hidden="true" />
          </button>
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
        onPendingChange={reportMedicine}
      />
      <FollowUpReceipt hidden={hideReview || (!overview && panel !== "follow_up")}
        key={`f:${draft.id}`} transcript={current} retained={draft.retained} consultationAt={draft.createdAt} lang={lang}
        overview={overview} onReview={() => openPanel("follow_up")} onShowTranscript={showSource} onPendingChange={reportFollowUp} />
      <MeasurementReceipt hidden={hideReview || panel !== "measurement_task"}
        key={`ms:${draft.id}`} transcript={current} retained={draft.retained} lang={lang} />
      <NoteReceipt hidden={hideReview || panel !== "note"}
        key={`n:${draft.id}`} transcript={current} retained={draft.retained} lang={lang}
        onKept={() => setNotesVersion((v) => v + 1)} />
      <KeptNotes hidden={hideReview || (!overview && panel !== "note")} transcript={current} lang={lang} version={notesVersion} />

      <details className="visit-disclosure visit-source" open={sourceOpen} onToggle={(event) => setSourceOpen(event.currentTarget.open)}>
        <summary id="visit-source-toggle" className="visit-disclosure-summary">
          <span className="visit-icon-label"><FileText size={18} aria-hidden="true" /> {t("consultation.transcript.title")}</span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="visit-disclosure-body">
          {!reviewingLatest && (
            <button type="button" className="button button-ghost" onClick={() => setView(null)}>{t("consultation.transcript.backLatest")}</button>
          )}
          <p className="row-meta">
            {sourceLabel(draft, t)} · <span lang={LANG[draft.locale]}>{LOCALE_NAMES[draft.locale]}</span> · {retentionLabel(draft, t)}
          </p>
          <p className="row-meta">
            {t(shown.revision === 1 ? "consultation.revision.metaOriginal" : "consultation.revision.meta", {
              shown: shown.revision, latest: latest.revision, time: formatTime(shown.savedAt, uiLocale),
            })}
          </p>

          {edit ? (
            <ol className="segments">
              {edit.map((s, i) => (
                <li key={s.id} className="segment">
                  <label className="field-label" htmlFor={`speaker-${s.id}`}>
                    {t("consultation.edit.speaker", { n: i + 1 })}
                  </label>
                  <select
                    id={`speaker-${s.id}`}
                    className="select"
                    value={s.speaker}
                    onChange={(e) => setEdit(edit.map((x) => (x.id === s.id ? { ...x, speaker: e.target.value as TranscriptSegment["speaker"] } : x)))}
                  >
                    {SPEAKERS.map((sp) => (
                      <option key={sp} value={sp}>
                        {t(sp === "unknown" ? "consultation.speaker.unknown" : sp === "doctor" ? "consultation.speaker.doctor" : "consultation.speaker.patient")}
                      </option>
                    ))}
                  </select>
                  <label className="visually-hidden" htmlFor={`text-${s.id}`}>
                    {t("consultation.edit.text", { n: i + 1 })}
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
                  <span className="segment-speaker">{speakerLabel(s, t)}</span>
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
                  {t("consultation.edit.save", { n: latest.revision + 1 })}
                </button>
                <button type="button" className="button" onClick={() => setEdit(null)}>
                  {t("consultation.edit.cancel")}
                </button>
              </>
            ) : confirmDiscard ? (
              <>
                <span className="hint" role="alert">
                  {t("consultation.discard.confirm", { count: latest.revision })}
                </span>
                <button type="button" className="button" onClick={() => void discard()}>
                  {t("consultation.discard.confirm.yes")}
                </button>
                <button type="button" className="button" onClick={() => setConfirmDiscard(false)}>
                  {t("consultation.discard.confirm.no")}
                </button>
              </>
            ) : (
              <>
                {shown.revision === latest.revision && (
                  <button type="button" className="button button-primary" onClick={() => setEdit(latest.segments.map((s) => ({ ...s })))}>
                    {t("consultation.edit.start")}
                  </button>
                )}
                {reviewingLatest && draft.retained && <button type="button" className="button" disabled={savingTask}
                  onClick={() => void addSelectedTask()}>{t("consultation.task.addSelected")}</button>}
                <button type="button" className="button" onClick={() => setConfirmDiscard(true)}>
                  {t("consultation.discard.transcript")}
                </button>
              </>
            )}
          </div>
          {taskMessage && reviewingLatest && !changingSource && (
            <p className="hint" role="status">
              {t(taskMessage === "added" ? "consultation.task.added" : taskMessage === "failed" ? "consultation.task.failed" : "consultation.task.select")}
            </p>
          )}
          {revs.length > 1 && !edit && (
            <details className="visit-disclosure visit-history">
              <summary className="visit-disclosure-summary">{t("consultation.revision.history")} <ChevronDown size={16} aria-hidden="true" /></summary>
              <ul className="rows">
                {[...revs].reverse().map((r) => (
                  <li key={r.revision} className="row">
                    <button type="button" className="link-button" aria-current={r.revision === shown.revision} onClick={() => setView(r.revision)}>
                      {t(r.revision === 1 ? "consultation.revision.original" : "consultation.revision", { n: r.revision })}
                    </button>
                    <span className="row-meta">{formatTime(r.savedAt, uiLocale)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </details>

      {reviewingLatest && overview && !changingSource && (
        <details className="visit-disclosure visit-more">
          <summary id="visit-more-toggle" className="visit-disclosure-summary">{t("consultation.more.toggle")} <ChevronDown size={16} aria-hidden="true" /></summary>
          <div className="actions visit-disclosure-body">
            {OTHER_ITEMS.map(([kind, label]) => (
              <button id={`visit-open-${kind}`} key={kind} type="button" className="button" onClick={() => openPanel(kind)}>{t(label)}</button>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
