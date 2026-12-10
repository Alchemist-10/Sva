import type { TFunction } from "@/lib/i18n/t";
import { createT } from "@/lib/i18n/t";
import { addDays, isLocalDate, localDateIn } from "./dates";
import { isUrgent } from "./urgent";

export const MAX_SYMPTOM_CHARS = 500;
export const MAX_DAYS_AGO = 30;

// What the user chose for "when did it start". `value` is the number of days or the date as typed.
export type OnsetKind = "not_sure" | "today" | "yesterday" | "days_ago" | "date";
export type OnsetInput = { kind: OnsetKind; value?: string };

// `raw` keeps the user's choice; `localDate` is that choice resolved in the profile time zone, or null when not given.
export type Onset = { raw: string; localDate: string | null };
export type SymptomDraft = { description: string; onset: Onset };

export type DraftResult =
  | { kind: "draft"; draft: SymptomDraft }
  | { kind: "clarify"; questions: string[] }
  | { kind: "urgent" };

type Resolved = { onset: Onset } | { question: string };

function resolveOnset(
  onset: OnsetInput | null,
  today: string,
  t: TFunction,
): Resolved {
  const v = onset?.value?.trim() ?? "";
  switch (onset?.kind) {
    case "not_sure":
      return { onset: { raw: "Not sure", localDate: null } };
    case "today":
      return { onset: { raw: "Today", localDate: today } };
    case "yesterday":
      return { onset: { raw: "Yesterday", localDate: addDays(today, -1) } };
    case "days_ago": {
      const n = /^\d{1,2}$/.test(v) ? Number(v) : 0;
      if (n < 1 || n > MAX_DAYS_AGO)
        return { question: t("today.onset.q.daysAgo", { max: MAX_DAYS_AGO }) };
      return { onset: { raw: `${n} ${n === 1 ? "day" : "days"} ago`, localDate: addDays(today, -n) } };
    }
    case "date":
      if (!isLocalDate(v)) return { question: t("today.onset.q.date") };
      if (v > today) return { question: t("today.onset.q.future") };
      return { onset: { raw: v, localDate: v } };
    default:
      return { question: t("today.onset.q.default") };
  }
}

// Pure: never guesses. Urgent wording stops the flow before anything else is checked.
export function draftSymptom(
  {
    text,
    onset,
    now,
    timeZone,
  }: { text: string; onset: OnsetInput | null; now: Date; timeZone: string },
  t: TFunction = createT("en-IN"),
): DraftResult {
  if (isUrgent(text)) return { kind: "urgent" };
  const description = text.trim();
  const questions: string[] = [];
  if (!description) questions.push(t("today.symptom.q.describe"));
  else if (description.length > MAX_SYMPTOM_CHARS)
    questions.push(t("today.symptom.q.tooLong", { max: MAX_SYMPTOM_CHARS }));
  const r = resolveOnset(onset, localDateIn(now, timeZone), t);
  if ("question" in r) questions.push(r.question);
  if (questions.length || !("onset" in r)) return { kind: "clarify", questions };
  return { kind: "draft", draft: { description, onset: r.onset } };
}
