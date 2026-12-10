"use client";

import { useEffect, useState } from "react";
import { useProfiles, useSession } from "@/components/ProfileProvider";
import { PageHeader } from "@/components/shell/AppShell";
import { useAccount } from "@/lib/account/useAccount";
import type { SharingRecord } from "@/lib/db/sharing";
import { useLocale, useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n/messages";
import { formatDateTime } from "@/lib/i18n/t";
import { loadSummaryInput, publishSummary } from "@/lib/sharing/publish";
import { buildSharedSummary } from "@/lib/sharing/summary";
import { StaleSessionError } from "@/lib/session/session";

type Summary = ReturnType<typeof buildSharedSummary>;
type Shown = { profileId: string; summary: Summary; record: SharingRecord };

// Same wording as the Today and adherence screens; "snoozed" is shown as due, as it is sent.
const DOSE_STATUS: Record<Summary["doses"][number]["status"], MessageKey> = {
  taken: "adherence.taken",
  skipped: "adherence.skipped",
  not_reported: "adherence.notReported",
  due: "sharing.status.due",
  upcoming: "sharing.status.upcoming",
};

export function SharingHeader() {
  const t = useT();
  return <PageHeader title={t("sharing.title")} />;
}

// Shows the summary that would be sent. It is built here for display only and never sent from this view.
export function WhatFamilySees() {
  const t = useT();
  const locale = useLocale();
  const { active, plans, doses, observations, sharing, session } = useProfiles();
  const current = useSession();
  const { status } = useAccount();
  const [shown, setShown] = useState<Shown | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    if (!active || !plans || !doses || !observations || !sharing) return;
    const profileId = active.id;
    const repos = { plans, doses, observations, sharing };
    loadSummaryInput(repos, active, new Date())
      .then(async (input) => ({ summary: buildSharedSummary(input), record: await sharing.get(profileId) }))
      .then(
        (view) => {
          if (session.isCurrent(current)) {
            setShown({ profileId, ...view });
            setFailedFor(null);
          }
        },
        () => {
          if (session.isCurrent(current)) setFailedFor(profileId);
        },
      );
  }, [active, plans, doses, observations, sharing, session, current, reloadCount]);

  const setReadings = async (value: boolean) => {
    if (!sharing) return;
    try {
      await session.commit(current, (id) => sharing.setShareReadings(id, id, value));
      setFailedFor(null);
      setReloadCount((n) => n + 1);
      // Sends the change now so an opt-out does not wait for the next foreground sync; the result is only recorded.
      if (active && plans && doses && observations) {
        publishSummary({ manager: session, session: session.current(), profile: active, repos: { plans, doses, observations, sharing }, signedIn: status === "signed_in" }, active.id).catch(() => undefined);
      }
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      setFailedFor(active?.id ?? null);
    }
  };

  if (!active) return <p className="hint">{t("sharing.noProfile")}</p>;
  if (failedFor === active.id)
    return (
      <>
        <p className="hint">{t("sharing.loadError")}</p>
        <div className="actions">
          <button type="button" className="button button-ghost" onClick={() => setReloadCount((n) => n + 1)}>
            {t("sharing.retry")}
          </button>
        </div>
      </>
    );
  if (!shown || shown.profileId !== active.id) return null;

  const { summary, record } = shown;
  const timeZone = active.timezone;

  return (
    <div>
      <p className="hint">{t("sharing.intro")}</p>
      <p className="hint">{t("sharing.selfReported")}</p>

      <section aria-labelledby="sharing-doses">
        <h2 id="sharing-doses">{t("sharing.doses.heading")}</h2>
        {summary.doses.length === 0 ? (
          <p>{t("sharing.doses.empty")}</p>
        ) : (
          <ul>
            {summary.doses.map((d) => (
              <li key={d.occurrenceId}>
                <span>{d.medicineLabel}</span> <span>{d.slotTime}</span> <span>{t(DOSE_STATUS[d.status])}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sharing-followup">
        <h2 id="sharing-followup">{t("sharing.followUp.heading")}</h2>
        {summary.nextFollowUp ? (
          <p>
            <span>{summary.nextFollowUp.date}</span> <span>{summary.nextFollowUp.time}</span> <span>{summary.nextFollowUp.facility}</span>
          </p>
        ) : (
          <p>{t("sharing.followUp.none")}</p>
        )}
      </section>

      <section aria-labelledby="sharing-readings">
        <h2 id="sharing-readings">{t("sharing.readings.heading")}</h2>
        <label>
          <input type="checkbox" checked={record.shareReadings} onChange={(e) => setReadings(e.target.checked)} /> {t("sharing.readings.toggle")}
        </label>
        <p className="hint">{t("sharing.readings.help")}</p>
        {!record.shareReadings ? (
          <p>{t("sharing.readings.off")}</p>
        ) : summary.readings && summary.readings.length > 0 ? (
          <ul>
            {summary.readings.map((r, i) => (
              <li key={i}>
                <span>{r.metric}</span> <span>{r.value}</span> <span>{r.unit}</span> <span>{formatDateTime(r.recordedAt, locale, timeZone)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t("sharing.readings.empty")}</p>
        )}
      </section>

      <section aria-labelledby="sharing-never">
        <h2 id="sharing-never">{t("sharing.never.heading")}</h2>
        <p>{t("sharing.never.text")}</p>
      </section>

      <p aria-live="polite">
        {record.lastPublishedAt
          ? t("sharing.lastSent", { time: formatDateTime(record.lastPublishedAt, locale, timeZone) })
          : t("sharing.notShared")}
      </p>
    </div>
  );
}
