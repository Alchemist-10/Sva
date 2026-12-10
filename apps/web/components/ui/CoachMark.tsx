"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/context";
import { useCoachMarks } from "@/lib/ux/coach";

export type CoachStep = { title: string; body: string };

// Non-blocking tip card. It renders nothing until the stored dismissal is read, and nothing after
// the user dismisses it, so it never covers the content it describes.
export function CoachMark({ surface, steps }: { surface: string; steps: readonly CoachStep[] }) {
  const t = useT();
  const { marks, dismissed, dismiss } = useCoachMarks(surface, steps);
  const [index, setIndex] = useState(0);
  if (dismissed !== false || marks.length === 0) return null;
  const at = Math.min(index, marks.length - 1);
  const step = marks[at];
  const last = at === marks.length - 1;
  return (
    <section
      className="coach-mark"
      role="region"
      aria-label={t("ux.coach.label")}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          dismiss();
        }
      }}
    >
      <p className="coach-mark-counter">{t("ux.coach.counter", { at: at + 1, of: marks.length })}</p>
      <h3 className="coach-mark-title">{step.title}</h3>
      <p className="coach-mark-body">{step.body}</p>
      <div className="coach-mark-actions">
        <button type="button" className="coach-mark-dismiss" onClick={dismiss}>
          {t("ux.coach.dismiss")}
        </button>
        {last ? (
          <button type="button" className="coach-mark-next" onClick={dismiss}>
            {t("ux.coach.gotIt")}
          </button>
        ) : (
          <button type="button" className="coach-mark-next" onClick={() => setIndex(at + 1)}>
            {t("ux.coach.next")}
          </button>
        )}
      </div>
    </section>
  );
}
