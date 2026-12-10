"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Observation } from "@/lib/db/observations";
import type { StoredSymptom } from "@/lib/db/symptoms";
import { useT } from "@/lib/i18n/context";
import { sinceYesterday } from "@/lib/plan/today";
import { StaleSessionError } from "@/lib/session/session";
import { useProfiles } from "./ProfileProvider";

type Loaded = { profileId: string; now: Date; observations: Observation[]; symptoms: StoredSymptom[] };

export function SinceYesterday() {
  const { active, observations, symptoms, session: manager } = useProfiles();
  const t = useT();
  const [data, setData] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!observations || !symptoms || !active) return;
    let live = true;
    const sess = manager.current();
    manager.guard(sess, Promise.all([observations.list(active.id), symptoms.list(active.id)])).then(
      ([o, s]) => live && setData({ profileId: active.id, now: new Date(), observations: o, symptoms: s }),
      (e) => {
        if (!live || e instanceof StaleSessionError) return;
        setData(null);
      },
    );
    return () => {
      live = false;
    };
  }, [observations, symptoms, active, manager]);

  if (!active || !data || data.profileId !== active.id) return null;
  const counts = sinceYesterday({ now: data.now, timeZone: active.timezone, observations: data.observations, symptoms: data.symptoms });
  if (counts.readings === 0 && counts.symptoms === 0) return null;

  const { readings, symptoms: notes } = counts;
  const line =
    readings > 0 && notes > 0
      ? t(
          readings === 1 && notes === 1
            ? "today.since.oneReadingOneNote"
            : readings === 1
              ? "today.since.oneReadingManyNotes"
              : notes === 1
                ? "today.since.manyReadingsOneNote"
                : "today.since.manyReadingsManyNotes",
          { readings, symptoms: notes },
        )
      : readings > 0
        ? t("today.since.readings", { count: readings })
        : t("today.since.symptoms", { count: notes });

  return (
    <p className="since-yesterday">
      {line} <Link href="/history">{t("today.since.history")}</Link>
    </p>
  );
}
