"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useProfiles, useSession } from "@/components/ProfileProvider";
import { PageHeader } from "@/components/shell/AppShell";
import { useT } from "@/lib/i18n/context";
import { groupReadings, type ReadingEntry } from "@/lib/plan/readings";
import { ReadingChart } from "./ReadingChart";
import { ReadingList } from "./ReadingList";
import styles from "./readings.module.css";

export function ReadingsHeader() {
  const t = useT();
  return <PageHeader title={t("readings.title")} />;
}

export function ReadingsView() {
  const t = useT();
  const { active, observations, session } = useProfiles();
  const current = useSession();
  const [list, setList] = useState<{ profileId: string; items: ReadingEntry[]; error: boolean } | null>(null);

  useEffect(() => {
    if (!observations || !active) return;
    const profileId = active.id;
    observations.list(profileId).then(
      (items) => session.isCurrent(current) && setList({ profileId, items, error: false }),
      () => session.isCurrent(current) && setList({ profileId, items: [], error: true }),
    );
  }, [observations, active, session, current]);

  if (!active || !list || list.profileId !== active.id) return null;
  const items = list.items;

  if (list.error) {
    return (
      <section className={styles.empty}>
        <p className="hint">{t("readings.loadError")}</p>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className={styles.empty}>
        <h2 className="section-heading">{t("readings.empty.heading")}</h2>
        <p className="hint">{t("readings.empty.text")}</p>
        <Link href="/" className="button button-primary">{t("readings.empty.action")}</Link>
      </section>
    );
  }

  const series = groupReadings(items);
  return (
    <>
      <p className={styles.intro}>{t("readings.intro")}</p>
      {series.map((s, i) => (
        <section key={i} className={styles.series} aria-labelledby={`readings-series-${i}`}>
          <h2 id={`readings-series-${i}`} className="section-heading">{t("readings.series.heading", { metric: s.metric, unit: s.unit })}</h2>
          {s.chartable ? <ReadingChart metric={s.metric} unit={s.unit} points={s.points} timeZone={active.timezone} /> : <p className="hint">{t("readings.chart.hint")}</p>}
          <ReadingList points={s.points} timeZone={active.timezone} />
        </section>
      ))}
    </>
  );
}
