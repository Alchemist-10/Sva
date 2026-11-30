import type { MedField, MedicationProposal } from "./medication";

const FREQ = { daily: "Daily", twice_daily: "Twice daily", weekly: "Weekly" } as const;
const DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" } as const;
const MEAL = { breakfast: "breakfast", lunch: "lunch", dinner: "dinner", food: "food" } as const;

type Qty = { value: number; unit: string } | null;
type Meal = { relation: "before" | "after" | "with"; meal: keyof typeof MEAL } | null;

export const fmtQty = (q: Qty) => (q ? `${q.value} ${q.unit}` : null);
export const fmtFreq = (f: keyof typeof FREQ | null) => (f ? FREQ[f] : null);
export const fmtDay = (d: keyof typeof DAYS | null) => (d ? DAYS[d] : null);
export const fmtMeal = (m: Meal) => (m ? `${m.relation[0].toUpperCase()}${m.relation.slice(1)} ${MEAL[m.meal]}` : null);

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
