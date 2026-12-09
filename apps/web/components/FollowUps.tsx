"use client";

import { ArrowLeft, ArrowRight, CalendarDays, FileText } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ConsultationDraft, DraftStore } from "@/lib/consultation/model";
import { answerExcerpts, answerParagraphs } from "@/lib/consultation/questions";
import type { FollowUp } from "@/lib/db/plans";
import { dayParts, fmtDateLong, localDateIn } from "@/lib/plan/dates";
import { useProfiles, useSession } from "./ProfileProvider";
import { LANG, sourceLabel } from "./consultation/labels";
import { TranscriptEditor } from "./consultation/TranscriptEditor";
import { BeforeNextVisit, SinceVisit } from "./VisitPreparation";

function useFollowUps(refreshKey = 0) {
  const { active, plans } = useProfiles();
  const [list, setList] = useState<{ profileId: string; items: FollowUp[] } | null>(null);
  useEffect(() => {
    if (!plans || !active) return;
    let live = true;
    plans.listFollowUps(active.id).then(
      (items) => live && setList({ profileId: active.id, items }),
      () => live && setList({ profileId: active.id, items: [] }),
    );
    return () => {
      live = false;
    };
  }, [plans, active, refreshKey]);
  const items = list && active && list.profileId === active.id ? list.items : [];
  // "Upcoming" is judged by the calendar date in the profile's time zone.
  const today = active ? localDateIn(new Date(), active.timezone) : null;
  return { items, today, loaded: !!list };
}

function Row({ f, featured = false }: { f: FollowUp; featured?: boolean }) {
  const { day, month } = dayParts(f.localDate);
  return (
    <li className={featured ? "row appt next-visit-tile" : "row appt"}>
      <span className="date-block" aria-hidden="true">
        <span className="date-block-day">{day}</span>
        <span className="date-block-month">{month}</span>
      </span>
      <span>
        <span className="row-title">{fmtDateLong(f.localDate)}</span>
        <span className="row-meta">
          {f.localTime ?? "No time given"}
          {f.facility ? ` · ${f.facility}` : ""}
        </span>
        <span className="row-meta">
          <span className="state state-pending">Follow-up reminder</span> Booking not confirmed
        </span>
        {f.resolvedFrom && (
          <span className="row-meta">
            {f.resolvedFrom.amount} {f.resolvedFrom.unit} after the consultation on {fmtDateLong(f.resolvedFrom.consultationDate)}
          </span>
        )}
      </span>
    </li>
  );
}

export function NextFollowUp() {
  const { items, today } = useFollowUps();
  const next = today ? items.find((f) => f.localDate >= today && f.status !== "completed") : undefined;
  if (!next) return null;
  return (
    <>
      <h3 className="section-heading">Next follow-up</h3>
      <ul className="rows">
        <Row f={next} />
      </ul>
      <p className="hint">
        <Link href="/appointments">All appointments</Link>
      </p>
    </>
  );
}

function UpcomingVisits({ upcoming, loaded }: { upcoming: FollowUp[]; loaded: boolean }) {
  const [next, ...later] = upcoming;
  return (
    <section className="card glass" aria-labelledby="upcoming-heading">
      <h2 id="upcoming-heading" className="section-heading">
        Next follow-up
      </h2>
      {!loaded ? <p className="hint" role="status">Loading follow-ups.</p> : next ? (
        <>
          <ul className="rows"><Row f={next} featured /></ul>
          {later.length > 0 && (
            <details className="visit-disclosure">
              <summary className="visit-disclosure-summary">Later follow-ups</summary>
              <ul className="rows">{later.map((f) => <Row key={f.id} f={f} />)}</ul>
            </details>
          )}
        </>
      ) : (
        <p className="visit-empty"><CalendarDays size={19} aria-hidden="true" /> No upcoming follow-ups.</p>
      )}
    </section>
  );
}

type TimelineEntry = { draft: ConsultationDraft; excerpt: string | null };

export function VisitsTimeline() {
  const { active, consultations } = useProfiles();
  const session = useSession();
  if (!active || !consultations) return null;
  return <ProfileTimeline key={session.id} store={consultations} profile={active} />;
}

function ProfileTimeline({ store, profile }: { store: DraftStore; profile: { id: string; displayName: string; timezone: string } }) {
  const session = useSession();
  const [visits, setVisits] = useState<TimelineEntry[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [since, setSince] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const { items, today, loaded } = useFollowUps(refreshKey);
  const [failed, setFailed] = useState(false);
  const timelineHeading = useRef<HTMLHeadingElement>(null);
  const visitHeading = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const drafts = await store.list(profile.id);
        const entries = await Promise.all(drafts.filter((draft) => draft.retained)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(async (draft): Promise<TimelineEntry> => {
            const revisions = await store.revisions(profile.id, draft.id).catch(() => []);
            const candidates = answerParagraphs(revisions.at(-1)?.segments ?? []);
            const speaker = candidates.find((segment) => segment.speaker === "doctor") ?? candidates[0];
            return { draft, excerpt: speaker ? answerExcerpts(speaker.text)[0] ?? null : null };
          }));
        if (live && !session.signal.aborted) {
          setVisits(entries);
          setFailed(false);
        }
      } catch {
        if (live && !session.signal.aborted) setFailed(true);
      }
    };
    void load();
    return () => { live = false; };
  }, [store, profile.id, refreshKey, session]);

  const visit = visits?.find(({ draft }) => draft.id === selected);
  const upcoming = items.filter((f) => today && f.localDate >= today && f.status !== "completed");
  const past = items.filter((f) => !today || f.localDate < today || f.status === "completed").reverse();
  const refresh = () => setRefreshKey((key) => key + 1);
  const closeVisit = (deleted: boolean) => {
    setSelected(null);
    setSince(false);
    refresh();
    requestAnimationFrame(() => (deleted ? timelineHeading.current : opener.current)?.focus());
  };

  return (
    <>
      {visit && (
        <>
          <button ref={visitHeading} type="button" className="link-button visit-timeline-back" onClick={() => closeVisit(false)}>
            <ArrowLeft size={18} aria-hidden="true" /> Back to visits
          </button>
          {since ? <SinceVisit key={visit.draft.id} visitAt={visit.draft.createdAt} /> : (
          <div className="card glass visit-review-shell">
            <TranscriptEditor key={visit.draft.id} store={store} draft={visit.draft} profileName={profile.displayName}
              onChanged={refresh} onDiscarded={() => closeVisit(true)}
              onQuestionSaved={(draft) => setVisits((entries) => entries?.map((entry) => entry.draft.id === draft.id ? { ...entry, draft } : entry) ?? null)} />
          </div>
          )}
        </>
      )}
      <div className="visits-timeline" hidden={!!visit}>
        <UpcomingVisits upcoming={upcoming} loaded={loaded} />
        <BeforeNextVisit nextDate={upcoming[0]?.localDate} />
        <section className="card glass" aria-labelledby="past-consultations">
          <h2 ref={timelineHeading} id="past-consultations" tabIndex={-1} className="section-heading">Past consultations</h2>
          {failed ? <p className="hint" role="status">Couldn’t load kept consultations.</p> : visits === null
            ? <p className="hint" role="status">Loading consultations.</p>
            : visits.length ? (
              <ol className="visits-history">
                {visits.map(({ draft, excerpt }) => (
                  <li key={draft.id} className="visits-history-entry">
                    <span className="visits-history-marker"><FileText size={18} aria-hidden="true" /></span>
                    <div>
                      <time className="row-title" dateTime={draft.createdAt}>{fmtDateLong(localDateIn(draft.createdAt, profile.timezone))}</time>
                      <span className="row-meta">{sourceLabel(draft)} · Kept on this device</span>
                      {excerpt && <p className="visits-excerpt"><q lang={LANG[draft.locale]}>{excerpt}</q></p>}
                      <button type="button" className="link-button visit-secondary-action" onClick={(event) => {
                        opener.current = event.currentTarget;
                        setSelected(draft.id);
                        requestAnimationFrame(() => visitHeading.current?.focus());
                      }}>
                        Open visit summary <ArrowRight size={16} aria-hidden="true" />
                      </button>
                    <button type="button" className="link-button visit-secondary-action" onClick={(event) => {
                      opener.current = event.currentTarget;
                      setSince(true);
                      setSelected(draft.id);
                      requestAnimationFrame(() => visitHeading.current?.focus());
                    }}>Since this visit <ArrowRight size={16} aria-hidden="true" /></button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="visit-empty">
                <FileText size={19} aria-hidden="true" />
                <span>Kept transcripts will appear here. <Link href="/consultation">Record a consultation</Link></span>
              </div>
            )}
        </section>
        {past.length > 0 && (
          <section className="card glass" aria-labelledby="past-heading">
            <h2 id="past-heading" className="section-heading">Past follow-up reminders</h2>
            <ul className="rows">{past.map((f) => <Row key={f.id} f={f} />)}</ul>
          </section>
        )}
      </div>
    </>
  );
}
