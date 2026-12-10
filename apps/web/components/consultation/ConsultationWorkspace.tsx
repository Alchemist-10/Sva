"use client";

import { ArrowLeft, ChevronDown, FileText, Keyboard } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MemoryDraftStore } from "@/lib/consultation/memoryStore";
import type { ConsultationDraft, DraftStore, NewDraft } from "@/lib/consultation/model";
import type { PreparedQuestion, PreparedQuestionChange } from "@/lib/consultation/questions";
import { useLocale, useT } from "@/lib/i18n/context";
import type { Session } from "@/lib/session/session";
import { DeleteAction, DeletedNotice } from "../DeleteData";
import { useProfiles, useSession } from "../ProfileProvider";
import { formatTime, LANG, LOCALE_NAMES, retentionLabel, sourceLabel } from "./labels";
import { NewTranscriptForm } from "./NewTranscriptForm";
import { RecordConsultation } from "./RecordConsultation";
import { TranscriptEditor } from "./TranscriptEditor";
import { PrepareQuestions } from "./VisitQuestions";

export function ConsultationWorkspace() {
  const { status, active, consultations, session: manager, changePreparedQuestions } = useProfiles();
  const session = useSession();
  const t = useT();
  if (status === "loading") return <p className="hint">{t("consultation.loading")}</p>;
  if (status === "unavailable" || !consultations)
    return (
      <p className="notice" role="alert">
        {t("consultation.storageUnavailable")}
      </p>
    );
  if (!active)
    return (
      <p className="empty">
        {t("consultation.chooseProfile")} <Link href="/">{t("consultation.goToToday")}</Link>
      </p>
    );
  // A new session (profile switch) remounts everything and drops session-only drafts.
  return (
    <Workspace
      key={session.id}
      profileId={active.id}
      profileName={active.displayName}
      locale={active.locale}
      repo={consultations}
      session={session}
      isCurrent={(s) => manager.isCurrent(s)}
      questions={active.preparedQuestions ?? []}
      onChangeQuestions={(change) => changePreparedQuestions(session, change)}
    />
  );
}

type WorkspaceProps = {
  profileId: string;
  profileName: string;
  locale: ConsultationDraft["locale"];
  repo: DraftStore;
  session: Session;
  isCurrent: (s: Session) => boolean;
  questions: PreparedQuestion[];
  onChangeQuestions: (change: PreparedQuestionChange) => Promise<void>;
};

function Workspace({ profileId, profileName, locale, repo, session, isCurrent, questions, onChangeQuestions }: WorkspaceProps) {
  const memory = useMemo(() => new MemoryDraftStore(), []);
  const [drafts, setDrafts] = useState<ConsultationDraft[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<"load" | null>(null);
  const t = useT();
  const uiLocale = useLocale();
  const [preparing, setPreparing] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [captureActive, setCaptureActive] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([repo.list(profileId), memory.list(profileId)]).then(
      ([kept, temp]) => live && setDrafts([...temp, ...kept].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
      () => live && setError("load"),
    );
    return () => {
      live = false;
    };
  }, [repo, memory, profileId, version]);

  useEffect(() => () => memory.clear(), [memory]);

  const storeFor = (d: ConsultationDraft) => (d.retained ? repo : memory);
  const current = drafts.find((d) => d.id === selected) ?? null;
  const savedDrafts = drafts.filter((d) => d.retained);
  const showManual = manualOpen && !captureActive;
  const refresh = () => setVersion((v) => v + 1);

  const create = async (input: NewDraft, retain: boolean) => {
    const { draft } = await (retain ? repo : memory).create({
      ...input,
      questions: questions.length ? questions : undefined,
    });
    if (!isCurrent(session)) return;
    setSelected(draft.id);
    setManualOpen(false);
    setCaptureActive(false);
    refresh();
  };

  return (
    <>
      {error && (
        <p className="notice" role="alert">
          {t("consultation.loadError")}
        </p>
      )}
      <DeletedNotice />
      {current ? (
        <>
          <div className="actions back-row">
            <button type="button" className="button button-ghost" onClick={() => setSelected(null)}>
              <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
              {t("consultation.backToTranscripts")}
            </button>
          </div>
          <div className="card glass visit-review-shell">
            <TranscriptEditor
              store={storeFor(current)}
              draft={current}
              profileName={profileName}
              onChanged={refresh}
              onQuestionSaved={(updated) => setDrafts((all) => all.map((draft) => draft.id === updated.id ? updated : draft))}
              onDiscarded={() => {
                setSelected(null);
                refresh();
              }}
            />
          </div>
        </>
      ) : preparing ? (
        <PrepareQuestions key={locale} questions={questions} onChangeQuestions={onChangeQuestions} locale={locale}
          session={session} isCurrent={isCurrent} onBack={() => setPreparing(false)} />
      ) : (
        <>
          <div className="consultation-entry">
            <div className="consultation-options">
              <RecordConsultation
                key={locale}
                profileId={profileId}
                profileName={profileName}
                locale={locale}
                session={session}
                isCurrent={isCurrent}
                onCreate={create}
                questionCount={questions.length}
                onPrepareQuestions={() => setPreparing(true)}
                onCaptureChange={setCaptureActive}
              />
              <section className="card glass-strong consultation-option consultation-option-manual" aria-labelledby="manual-entry-heading">
                <div className="consultation-option-heading">
                  <span className="consultation-option-icon"><Keyboard size={23} strokeWidth={1.75} aria-hidden="true" /></span>
                  <h2 id="manual-entry-heading" className="section-heading">{t("consultation.enter.title")}</h2>
                </div>
                <p className="hint">{t("consultation.enter.hint")}</p>
                <button
                  type="button"
                  className="button button-glass button-large consultation-manual-toggle"
                  aria-controls="consultation-manual"
                  aria-expanded={showManual}
                  disabled={captureActive}
                  onClick={() => setManualOpen((open) => !open)}
                >
                  {t("consultation.enter.toggle")} <ChevronDown size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </section>
            </div>
            <section id="consultation-manual" className="card glass" hidden={!showManual} aria-labelledby="new-transcript-heading">
              <NewTranscriptForm profileId={profileId} defaultLocale={locale} onCreate={create} />
            </section>
            <section className="card glass consultation-saved" aria-labelledby="drafts-heading">
              <h2 id="drafts-heading" className="section-heading">
                {t("consultation.saved.title")}
              </h2>
              {savedDrafts.length === 0 ? (
                <p className="empty-state">
                  <FileText size={28} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t("consultation.saved.empty", { name: profileName })}</span>
                </p>
              ) : (
                <ul className="rows">
                  {savedDrafts.map((d) => (
                    <li key={d.id}>
                      <button type="button" className="row row-button" onClick={() => setSelected(d.id)}>
                        <span className="row-title">
                          {sourceLabel(d, t)} · <span lang={LANG[d.locale]}>{LOCALE_NAMES[d.locale]}</span>
                        </span>
                        <span className="state">{t("consultation.revision", { n: d.latestRevision })}</span>
                        <span className="row-meta">
                          {t("consultation.saved.meta", { retention: retentionLabel(d, t), time: formatTime(d.updatedAt, uiLocale) })}
                        </span>
                      </button>
                      <div className="row-meta row-extra">
                        <DeleteAction scope={{ kind: "consultation", profileId, consultationId: d.id }} label={t("consultation.saved.delete")} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
