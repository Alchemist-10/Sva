"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MemoryDraftStore } from "@/lib/consultation/memoryStore";
import type { ConsultationDraft, DraftStore, NewDraft } from "@/lib/consultation/model";
import type { Session } from "@/lib/session/session";
import { DeleteAction, DeletedNotice } from "../DeleteData";
import { useProfiles, useSession } from "../ProfileProvider";
import { formatTime, LANG, LOCALE_NAMES, retentionLabel, sourceLabel } from "./labels";
import { NewTranscriptForm } from "./NewTranscriptForm";
import { RecordConsultation } from "./RecordConsultation";
import { TranscriptEditor } from "./TranscriptEditor";

export function ConsultationWorkspace() {
  const { status, active, consultations, session: manager } = useProfiles();
  const session = useSession();
  if (status === "loading") return <p className="hint">Loading.</p>;
  if (status === "unavailable" || !consultations)
    return (
      <p className="notice" role="alert">
        This browser could not open local storage. Try a normal (not private) window.
      </p>
    );
  if (!active)
    return (
      <p className="empty">
        Choose a profile first. <Link href="/">Go to Today</Link>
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
};

function Workspace({ profileId, profileName, locale, repo, session, isCurrent }: WorkspaceProps) {
  const memory = useMemo(() => new MemoryDraftStore(), []);
  const [drafts, setDrafts] = useState<ConsultationDraft[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([repo.list(profileId), memory.list(profileId)]).then(
      ([kept, temp]) => live && setDrafts([...temp, ...kept].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
      () => live && setError("Couldn't load transcripts."),
    );
    return () => {
      live = false;
    };
  }, [repo, memory, profileId, version]);

  useEffect(() => () => memory.clear(), [memory]);

  const storeFor = (d: ConsultationDraft) => (d.retained ? repo : memory);
  const current = drafts.find((d) => d.id === selected) ?? null;
  const refresh = () => setVersion((v) => v + 1);

  const create = async (input: NewDraft, retain: boolean) => {
    const { draft } = await (retain ? repo : memory).create(input);
    setSelected(draft.id);
    refresh();
  };

  return (
    <>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <DeletedNotice />
      {current ? (
        <>
          <div className="actions">
            <button type="button" className="link-button" onClick={() => setSelected(null)}>
              Back to transcripts
            </button>
          </div>
          <TranscriptEditor
            store={storeFor(current)}
            draft={current}
            onChanged={refresh}
            onDiscarded={() => {
              setSelected(null);
              refresh();
            }}
          />
        </>
      ) : (
        <>
          {drafts.length > 0 && (
            <section className="section" aria-labelledby="drafts-heading">
              <h2 id="drafts-heading" className="section-heading">
                Transcripts for this profile
              </h2>
              <ul className="rows">
                {drafts.map((d) => (
                  <li key={d.id} className="row">
                    <button type="button" className="link-button row-title" onClick={() => setSelected(d.id)}>
                      {sourceLabel(d)} · <span lang={LANG[d.locale]}>{LOCALE_NAMES[d.locale]}</span>
                    </button>
                    <span className="state">Revision {d.latestRevision}</span>
                    <span className="row-meta">
                      {retentionLabel(d)} · Updated {formatTime(d.updatedAt)}
                    </span>
                    {d.retained && (
                      <div className="row-meta">
                        <DeleteAction scope={{ kind: "consultation", profileId, consultationId: d.id }} label="Delete this consultation" />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <RecordConsultation
            key={locale}
            profileId={profileId}
            profileName={profileName}
            locale={locale}
            session={session}
            isCurrent={isCurrent}
            onCreate={create}
          />
          <section className="section">
            <NewTranscriptForm profileId={profileId} defaultLocale={locale} onCreate={create} />
          </section>
        </>
      )}
    </>
  );
}
