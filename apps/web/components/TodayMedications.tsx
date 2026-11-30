"use client";

import { useEffect, useState } from "react";
import type { MedicationPlan } from "@/lib/db/plans";
import { fmtDate, localDateIn } from "@/lib/plan/dates";
import { fmtDay, fmtFreq, fmtMeal, fmtQty } from "@/lib/plan/format";
import { useProfiles } from "./ProfileProvider";

const METHOD = { prescription_checked: "checked against prescription", clinician_confirmed: "confirmed with clinician" } as const;

export function TodayMedications() {
  const { active, plans } = useProfiles();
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
    return <p className="empty">No care plan yet. Start a consultation or try the fictional example.</p>;
  return (
    <ul className="rows">
      {items.map((p) => (
        <li key={p.id} className="row">
          <span className="row-title">
            {p.nameRaw}
            {p.strength ? ` ${fmtQty(p.strength)}` : ""}
          </span>
          <span className="state state-ready">Verified</span>
          <span className="row-meta">
            {[fmtQty(p.dose), fmtFreq(p.frequency), fmtDay(p.weekday), fmtMeal(p.mealTiming), p.explicitTimes?.join(", ")].filter(Boolean).join(" · ")}
          </span>
          <span className="row-meta">
            Source: consultation transcript, {METHOD[p.verification.method]}
            {p.provenance.transcriptRetained ? "" : " · transcript not kept"}
          </span>
          {p.candidateVersion > 1 && active && (
            <span className="row-meta">
              Corrected on {fmtDate(localDateIn(p.createdAt, active.timezone))} (version {p.candidateVersion})
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
