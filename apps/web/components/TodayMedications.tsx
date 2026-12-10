"use client";

import { useEffect, useState } from "react";
import type { MedicationPlan } from "@/lib/db/plans";
import { fmtDate, localDateIn } from "@/lib/plan/dates";
import { fmtDay, fmtFreq, fmtMeal, fmtQty } from "@/lib/plan/format";
import type { MessageKey } from "@/lib/i18n/messages";
import { useT } from "@/lib/i18n/context";
import { useProfiles } from "./ProfileProvider";

const METHOD: Record<string, MessageKey> = {
  prescription_checked: "today.med.method.prescription",
  clinician_confirmed: "today.med.method.clinician",
};

export function TodayMedications() {
  const { active, plans } = useProfiles();
  const t = useT();
  const [list, setList] = useState<{ profileId: string; items: MedicationPlan[] } | null>(null);

  useEffect(() => {
    if (!plans || !active) return;
    let live = true;
    plans.listActive(active.id).then((items) => live && setList({ profileId: active.id, items }), () => live && setList({ profileId: active.id, items: [] }));
    return () => {
      live = false;
    };
  }, [plans, active]);

  const items = list && active && list.profileId === active.id ? list.items : [];
  if (items.length === 0)
    return <p className="empty">{t("today.med.empty")}</p>;
  return (
    <ul className="rows">
      {items.map((p) => (
        <li key={p.id} className="row">
          <span className="row-title">
            {p.nameRaw}
            {p.strength ? ` ${fmtQty(p.strength)}` : ""}
          </span>
          <span className="state state-ready">{t("today.state.verified")}</span>
          <span className="row-meta">
            {[
              fmtQty(p.dose),
              fmtFreq(p.frequency, t),
              fmtDay(p.weekday, t),
              fmtMeal(p.mealTiming, t),
              p.explicitTimes?.join(", "),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="row-meta">
            {t("today.med.source", {
              method: t(METHOD[p.verification.method]),
            })}
            {p.provenance.transcriptRetained
              ? ""
              : t("today.med.transcriptNotKept")}
          </span>
          {p.candidateVersion > 1 && active && (
            <span className="row-meta">
              {t("today.med.corrected", {
                date: fmtDate(localDateIn(p.createdAt, active.timezone)),
                version: p.candidateVersion,
              })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
