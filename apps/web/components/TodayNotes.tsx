"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/context";
import { useProfiles } from "./ProfileProvider";

// Only a count: notes are kept for review and are not part of the care plan.
export function TodayNotes() {
  const { active, notes } = useProfiles();
  const t = useT();
  const [count, setCount] = useState<{ profileId: string; n: number } | null>(
    null,
  );

  useEffect(() => {
    if (!notes || !active) return;
    let live = true;
    notes.list(active.id).then(
      (items) => live && setCount({ profileId: active.id, n: items.length }),
      () => live && setCount({ profileId: active.id, n: 0 }),
    );
    return () => {
      live = false;
    };
  }, [notes, active]);

  const n = count && active && count.profileId === active.id ? count.n : 0;
  if (n === 0) return null;
  return <p className="row-meta">{t("today.notes.kept", { count: n })}</p>;
}
