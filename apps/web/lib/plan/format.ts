import type { MessageKey } from "@/lib/i18n/messages";
import { createT, type TFunction } from "@/lib/i18n/t";
import type { MedField, MedicationProposal } from "./medication";

// Values are message keys: the English text lives in the catalog, and stored
// or compared values stay as the raw keys below.
const FREQ = {
  daily: "today.freq.daily",
  twice_daily: "today.freq.twiceDaily",
  weekly: "today.freq.weekly",
} as const satisfies Record<string, MessageKey>;
const DAYS = {
  mon: "today.day.mon",
  tue: "today.day.tue",
  wed: "today.day.wed",
  thu: "today.day.thu",
  fri: "today.day.fri",
  sat: "today.day.sat",
  sun: "today.day.sun",
} as const satisfies Record<string, MessageKey>;
const MEAL = {
  breakfast: "today.meal.breakfast",
  lunch: "today.meal.lunch",
  dinner: "today.meal.dinner",
  food: "today.meal.food",
} as const satisfies Record<string, MessageKey>;
const RELATION = {
  before: "today.meal.before",
  after: "today.meal.after",
  with: "today.meal.with",
} as const satisfies Record<string, MessageKey>;

type Qty = { value: number; unit: string } | null;
type Meal = { relation: keyof typeof RELATION; meal: keyof typeof MEAL } | null;

export const fmtQty = (q: Qty) => (q ? `${q.value} ${q.unit}` : null);
export const fmtFreq = (
  f: keyof typeof FREQ | null,
  t: TFunction = createT("en-IN"),
) => (f ? t(FREQ[f]) : null);
export const fmtDay = (
  d: keyof typeof DAYS | null,
  t: TFunction = createT("en-IN"),
) => (d ? t(DAYS[d]) : null);
export const fmtMeal = (m: Meal, t: TFunction = createT("en-IN")) =>
  m ? t(RELATION[m.relation], { meal: t(MEAL[m.meal]) }) : null;
export function fieldValue(p: MedicationProposal, k: MedField): string | null {
  switch (k) {
    case "name":
      return p.name.value;
    case "strength":
      return fmtQty(p.strength.value);
    case "dose":
      return fmtQty(p.dose.value);
    case "frequency":
      return fmtFreq(p.frequency.value);
    case "weekday":
      return fmtDay(p.weekday.value);
    case "mealTiming":
      return fmtMeal(p.mealTiming.value);
    case "explicitTimes":
      return p.explicitTimes.value?.join(", ") ?? null;
    case "startDate":
      return p.startDate.value;
  }
}
