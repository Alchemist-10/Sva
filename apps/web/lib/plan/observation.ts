import { isLocalDate, localDateIn } from "./dates";
import { localTimeIn } from "./occurrences";

// A self-reported measurement (#24). The value and unit are kept exactly as the
// user gave them: no conversion, no inferred unit, no "high"/"normal" label, no target.
export const UNITS = ["mg/dL", "mmol/L", "mmHg", "kg", "°C", "bpm", "%"] as const;
export const OTHER = "other";
const PAIR_UNIT = "mmHg";
export const METRIC_MAX = 120;
export const UNIT_MAX = 40;
export const CONTEXT_MAX = 200;

export type ObservationInput = {
  metric: string;
  taskId: string | null;
  valueRaw: string;
  // One of UNITS, OTHER, or "" when nothing is chosen.
  unit: string;
  unitOther: string;
  date: string;
  time: string;
  context: string;
  timeZone: string;
};

export type ObservationDraft = {
  metric: string;
  taskId: string | null;
  valueRaw: string;
  value: number | null;
  values: [number, number] | null;
  unit: string;
  measuredAt: string;
  measuredLocalDate: string;
  context: string | null;
};

const NUM = /^-?(\d+(\.\d+)?|\.\d+)$/;
const LEAD = /^-?(\d+(\.\d+)?|\.\d+)\s*(.+)$/;

type Parsed = { value: number; values: null } | { value: null; values: [number, number] } | { issue: string };

// Parses the value as typed. One decimal number (dot as decimal mark), or two
// numbers "120/80" only when the unit is mmHg (both kept, raw text unchanged).
export function parseValue(raw: string, unit: string): Parsed {
  const s = raw.trim();
  if (!s) return { issue: "Enter the number you measured." };
  if (NUM.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) ? { value: n, values: null } : { issue: "That number is too large. Check the value." };
  }
  const pair = s.split("/").map((x) => x.trim());
  if (pair.length === 2 && pair.every((x) => NUM.test(x))) {
    if (unit !== PAIR_UNIT) return { issue: `Two numbers like ${s} are only accepted with ${PAIR_UNIT}. Check the value and unit.` };
    const [a, b] = pair.map(Number);
    return Number.isFinite(a) && Number.isFinite(b) ? { value: null, values: [a, b] } : { issue: "That number is too large. Check the value." };
  }
  if (/^-?\d+,\d+$/.test(s)) return { issue: `Is ${s} a decimal? Type it with a dot, like ${s.replace(",", ".")}.` };
  const m = LEAD.exec(s);
  if (m) return { issue: `The value includes "${m[3]}". Type only the number and choose the unit separately.` };
  return { issue: "The value must be a number, like 130 or 36.6." };
}

const offsetMs = (at: number, timeZone: string) => {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(at));
  const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - at;
};

// The instant of a wall-clock date and time in a time zone, or null when that
// time does not exist there (a DST gap).
export function instantIn(date: string, time: string, timeZone: string): Date | null {
  if (!isLocalDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let at = wall - offsetMs(wall, timeZone);
  at = wall - offsetMs(at, timeZone);
  const r = new Date(at);
  return localDateIn(r, timeZone) === date && localTimeIn(r, timeZone) === time ? r : null;
}

export function draftObservation(input: ObservationInput, now: Date): { ok: true; draft: ObservationDraft } | { ok: false, issues: string[] } {
  const issues: string[] = [];
  const metric = input.metric.trim();
  if (!metric) issues.push("What did you measure?");
  else if (metric.length > METRIC_MAX) issues.push(`Keep what you measured under ${METRIC_MAX} characters.`);

  let unit = "";
  if (!input.unit) issues.push("Which unit was it in? Choose one; Sva never guesses a unit.");
  else if (input.unit === OTHER) {
    unit = input.unitOther.trim();
    if (!unit) issues.push("Type the unit exactly as shown on the device or report.");
    else if (unit.length > UNIT_MAX) issues.push(`Keep the unit under ${UNIT_MAX} characters.`);
  } else if ((UNITS as readonly string[]).includes(input.unit)) unit = input.unit;
  else issues.push("Choose a unit from the list or Other.");

  const v = parseValue(input.valueRaw, unit);
  if ("issue" in v) issues.push(v.issue);

  let at: Date | null = null;
  if (!input.date || !input.time) issues.push("When was it measured? Enter the date and time.");
  else {
    at = instantIn(input.date, input.time, input.timeZone);
    if (!at) issues.push(`That date or time does not exist in ${input.timeZone}. Check it.`);
    else if (at.getTime() > now.getTime()) issues.push("That time is in the future. Enter when it was measured.");
  }

  const context = input.context.trim();
  if (context.length > CONTEXT_MAX) issues.push(`Keep the context under ${CONTEXT_MAX} characters.`);

  if (issues.length || "issue" in v || !at) return { ok: false, issues };
  return {
    ok: true,
    draft: {
      metric,
      taskId: input.taskId,
      valueRaw: input.valueRaw,
      value: v.value,
      values: v.values,
      unit,
      measuredAt: at.toISOString(),
      measuredLocalDate: input.date,
      context: context || null,
    },
  };
}

// Re-checks a draft against its own raw text, unit and time zone (used before writing).
export function draftIssues(d: ObservationDraft, timeZone: string, now: Date): string[] {
  const unitOk = (UNITS as readonly string[]).includes(d.unit) ? d.unit : OTHER;
  const r = draftObservation(
    {
      metric: d.metric,
      taskId: d.taskId,
      valueRaw: d.valueRaw,
      unit: unitOk,
      unitOther: d.unit,
      date: d.measuredLocalDate,
      time: localTimeIn(new Date(d.measuredAt), timeZone),
      context: d.context ?? "",
      timeZone,
    },
    now,
  );
  if (!r.ok) return r.issues;
  const x = r.draft;
  const same =
    x.metric === d.metric &&
    x.unit === d.unit &&
    x.value === d.value &&
    JSON.stringify(x.values) === JSON.stringify(d.values) &&
    x.measuredAt === d.measuredAt &&
    x.context === d.context;
  return same ? [] : ["The entry changed after it was checked. Preview it again."];
}

export const fmtValue = (d: { valueRaw: string; unit: string }) => `${d.valueRaw.trim()} ${d.unit}`;
