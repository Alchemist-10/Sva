"use client";

import { Circle, CircleCheck, CircleSlash } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocale, useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n/messages";
import { type AdherenceRow, buildAdherence } from "@/lib/plan/adherence";
import { fmtQty } from "@/lib/plan/format";
import { StaleSessionError } from "@/lib/session/session";
import { useProfiles } from "./ProfileProvider";

type State = "taken" | "skipped" | "not_reported";

// Each state has its own shape, so the strip reads without colour. The text is the accessible name.
const MARK: Record<State, { Icon: typeof Circle; key: MessageKey }> = {
  taken: { Icon: CircleCheck, key: "adherence.taken" },
  skipped: { Icon: CircleSlash, key: "adherence.skipped" },
  not_reported: { Icon: Circle, key: "adherence.notReported" },
};

export function AdherenceStrip() {
  const { active, plans, doses, session: manager } = useProfiles();
  const t = useT();
  const locale = useLocale();
  const [data, setData] = useState<{ profileId: string; rows: AdherenceRow[] } | null>(null);

  useEffect(() => {
    if (!plans || !doses || !active) return;
    let live = true;
    const profileId = active.id;
    const s = manager.current();
    manager
      .guard(s, Promise.all([plans.listVersions(profileId), doses.reports(profileId)]))
      .then(([versions, reports]) => {
        if (!live) return;
        const rows = buildAdherence({ plans: versions, reports, now: new Date(), timeZone: active.timezone });
        setData({ profileId, rows });
      })
      .catch((e) => {
        if (!live || e instanceof StaleSessionError) return;
        setData({ profileId, rows: [] });
      });
    return () => {
      live = false;
    };
  }, [plans, doses, active, manager]);

  if (!active) return null;
  const rows = data && data.profileId === active.id ? data.rows : [];
  const fmt = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

  return (
    <div className="adherence">
      <h2 className="adherence-title">{t("adherence.heading")}</h2>
      {rows.length === 0 ? (
        <p className="empty">{t("adherence.noPlan")}</p>
      ) : (
        rows.map((row) => (
          <div key={row.candidateId} className="adherence-row">
            <p className="row-title">
              {row.name}
              {row.strength ? ` ${fmtQty(row.strength)}` : ""}
            </p>
            <div style={{ overflowX: "auto" }}>
              <ol style={{ display: "grid", gridTemplateColumns: "repeat(14, minmax(30px, 1fr))", gap: 4, minWidth: 14 * 34, listStyle: "none", margin: 0, padding: 0 }}>
                {row.cells.map((cell, i) => (
                  <li key={cell.date} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                    <span aria-hidden="true" className="hint">
                      {fmt(cell.date, { weekday: "narrow" })}
                    </span>
                    <span aria-hidden="true">{fmt(cell.date, { day: "numeric" })}</span>
                    {cell.slots.map(({ slot, state }) => {
                      const { Icon, key } = MARK[state];
                      const label = state === "not_reported" && i === row.cells.length - 1 ? t("adherence.notReportedYet") : t(key);
                      return (
                        <span key={slot} role="img" aria-label={t("adherence.cellLabel", { date: fmt(cell.date, { day: "numeric", month: "short" }), state: label })}>
                          <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                        </span>
                      );
                    })}
                  </li>
                ))}
              </ol>
            </div>
            {row.boundaries.map((b) => (
              <p key={`${b.date}:${b.toVersion}`} className="hint">
                {t("adherence.planChanged", { date: fmt(b.date, { day: "numeric", month: "short" }) })}
              </p>
            ))}
          </div>
        ))
      )}
      <ul className="adherence-legend" style={{ display: "flex", flexWrap: "wrap", gap: 12, listStyle: "none", margin: 0, padding: 0 }}>
        {(Object.keys(MARK) as State[]).map((state) => {
          const { Icon, key } = MARK[state];
          return (
            <li key={state} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{t(key)}</span>
            </li>
          );
        })}
      </ul>
      <p className="hint">{t("adherence.legend")}</p>
    </div>
  );
}
