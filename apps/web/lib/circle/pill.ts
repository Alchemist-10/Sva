import type { CirclePerson, SharedSummary } from "@sva/contracts";
import type { z } from "zod";
import { circleView } from "@/lib/i18n/messages/circleView";
import { translate } from "@/lib/i18n/t";
import type { LocaleCode } from "@/lib/i18n/types";

// Pure helpers for the caregiver status pill. Nothing here reads the clock or the network: the
// caller passes `now`, so the 24 h rule can be tested with a frozen time.

type Person = z.infer<typeof CirclePerson>;
type Summary = z.infer<typeof SharedSummary>;

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export type DoseCounts = {
  taken: number;
  skipped: number;
  notReported: number;
  total: number;
};

// Due and upcoming doses are not reported yet, so they count toward the total only.
export function doseCounts(summary: Summary | null): DoseCounts | null {
  if (!summary) return null;
  const counts: DoseCounts = { taken: 0, skipped: 0, notReported: 0, total: summary.doses.length };
  for (const dose of summary.doses) {
    if (dose.status === "taken") counts.taken += 1;
    else if (dose.status === "skipped") counts.skipped += 1;
    else if (dose.status === "not_reported") counts.notReported += 1;
  }
  return counts;
}

export function isStale(publishedAt: string | null, now: Date): boolean {
  if (publishedAt === null) return false;
  return now.getTime() - Date.parse(publishedAt) > DAY_MS;
}

// Returns the relative phrase only ("40 minutes ago"); the caller wraps it in the "Updated" text.
export function ageLabel(publishedAt: string, now: Date, locale: LocaleCode): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const ms = Math.max(0, now.getTime() - Date.parse(publishedAt));
  if (ms < MINUTE_MS) return rtf.format(0, "minute");
  if (ms < HOUR_MS) return rtf.format(-Math.floor(ms / MINUTE_MS), "minute");
  if (ms < DAY_MS) return rtf.format(-Math.floor(ms / HOUR_MS), "hour");
  return rtf.format(-Math.floor(ms / DAY_MS), "day");
}

export type PillModel = {
  title: string;
  countText: string | null;
  ageText: string;
  stale: boolean;
  staleText: string | null;
  dot: "sos" | "not_reported" | null;
  dotText: string | null;
  ariaLabel: string;
};

export function pillModel(person: Person, now: Date, locale: LocaleCode): PillModel {
  const showAdherence = person.scopes.includes("view_adherence");
  const counts = doseCounts(person.summary);

  const countText =
    showAdherence && counts !== null
      ? translate(circleView, "circleView.count", locale, { taken: counts.taken, total: counts.total })
      : null;

  const ageText =
    person.publishedAt === null
      ? translate(circleView, "circleView.noUpdate", locale)
      : translate(circleView, "circleView.updated", locale, { ago: ageLabel(person.publishedAt, now, locale) });

  const stale = person.stale || isStale(person.publishedAt, now);
  const staleText = stale ? translate(circleView, "circleView.stale", locale) : null;

  let dot: PillModel["dot"] = null;
  let dotText: string | null = null;
  if (person.sosActive) {
    dot = "sos";
    dotText = translate(circleView, "circleView.dotSos", locale);
  } else if (showAdherence && counts !== null && counts.notReported > 0) {
    dot = "not_reported";
    dotText = translate(circleView, "circleView.dotNotReported", locale);
  }

  const ariaLabel = [person.displayName, countText, ageText, staleText, dotText]
    .filter((part): part is string => part !== null)
    .join(". ");

  return { title: person.displayName, countText, ageText, stale, staleText, dot, dotText, ariaLabel };
}
