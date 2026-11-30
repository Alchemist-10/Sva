"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FollowUp } from "@/lib/db/plans";
import { dayParts, fmtDateLong, localDateIn } from "@/lib/plan/dates";
import { useProfiles } from "./ProfileProvider";

function useFollowUps() {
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
  }, [plans, active]);
  const items = list && active && list.profileId === active.id ? list.items : [];
  // "Upcoming" is judged by the calendar date in the profile's time zone.
  const today = active ? localDateIn(new Date(), active.timezone) : null;
  return { items, today, loaded: !!list };
}

function Row({ f }: { f: FollowUp }) {
  const { day, month } = dayParts(f.localDate);
  return (
    <li className="row appt">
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
  const next = today ? items.find((f) => f.localDate >= today) : undefined;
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

export function AppointmentList() {
  const { items, today, loaded } = useFollowUps();
  if (!loaded) return <p className="hint">Loading appointments.</p>;
  if (items.length === 0)
    return (
      <p className="empty">
        No follow-ups yet. Add one from a <Link href="/consultation">consultation transcript</Link>.
      </p>
    );
  const upcoming = items.filter((f) => today && f.localDate >= today);
  const past = items.filter((f) => !(today && f.localDate >= today)).reverse();
  return (
    <>
      <section className="section" aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="section-heading">
          Upcoming
        </h2>
        {upcoming.length ? (
          <ul className="rows">
            {upcoming.map((f) => (
              <Row key={f.id} f={f} />
            ))}
          </ul>
        ) : (
          <p className="empty">No upcoming follow-ups.</p>
        )}
      </section>
      {past.length > 0 && (
        <section className="section" aria-labelledby="past-heading">
          <h2 id="past-heading" className="section-heading">
            Past
          </h2>
          <ul className="rows">
            {past.map((f) => (
              <Row key={f.id} f={f} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
