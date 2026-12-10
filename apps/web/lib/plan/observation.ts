import type { TFunction } from "@/lib/i18n/t";
import { createT } from "@/lib/i18n/t";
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

type Parsed =
  | { value: number; values: null }
  | { value: null; values: [number, number] }
  | { issue: string };

// Parses the value as typed. One decimal number (dot as decimal mark), or two
// numbers "120/80" only when the unit is mmHg (both kept, raw text unchanged).
export function parseValue(
  raw: string,
  unit: string,
  t: TFunction = createT("en-IN"),
): Parsed {
  const s = raw.trim();
  if (!s) return { issue: t("today.obs.valueMissing") };
  if (NUM.test(s)) {
    const n = Number(s);
    return Number.isFinite(n)
      ? { value: n, values: null }
      : { issue: t("today.obs.valueLarge") };
  }
  const pair = s.split("/").map((x) => x.trim());
  if (pair.length === 2 && pair.every((x) => NUM.test(x))) {
    if (unit !== PAIR_UNIT)
      return { issue: t("today.obs.pairUnit", { value: s, unit: PAIR_UNIT }) };
    const [a, b] = pair.map(Number);
    return Number.isFinite(a) && Number.isFinite(b)
      ? { value: null, values: [a, b] }
      : { issue: t("today.obs.valueLarge") };
  }
  if (/^-?\d+,\d+$/.test(s))
    return {
      issue: t("today.obs.decimal", { value: s, fixed: s.replace(",", ".") }),
    };
  const m = LEAD.exec(s);
  if (m) return { issue: t("today.obs.unitInValue", { rest: m[3] }) };
  return { issue: t("today.obs.valueNotNumber") };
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

export function draftObservation(
  input: ObservationInput,
  now: Date,
  t: TFunction = createT("en-IN"),
): { ok: true; draft: ObservationDraft } | { ok: false; issues: string[] } {
  const issues: string[] = [];
  const metric = input.metric.trim();
  if (!metric) issues.push(t("today.obs.metricMissing"));
  else if (metric.length > METRIC_MAX)
    issues.push(t("today.obs.metricLong", { max: METRIC_MAX }));

  let unit = "";
  if (!input.unit) issues.push(t("today.obs.unitMissing"));
  else if (input.unit === OTHER) {
    unit = input.unitOther.trim();
    if (!unit) issues.push(t("today.obs.unitOtherMissing"));
    else if (unit.length > UNIT_MAX)
      issues.push(t("today.obs.unitLong", { max: UNIT_MAX }));
  } else if ((UNITS as readonly string[]).includes(input.unit)) unit = input.unit;
  else issues.push(t("today.obs.unitChoose"));

  const v = parseValue(input.valueRaw, unit, t);
  if ("issue" in v) issues.push(v.issue);

  let at: Date | null = null;
  if (!input.date || !input.time) issues.push(t("today.obs.whenMissing"));
  else {
    at = instantIn(input.date, input.time, input.timeZone);
    if (!at) issues.push(t("today.obs.whenInvalid", { zone: input.timeZone }));
    else if (at.getTime() > now.getTime())
      issues.push(t("today.obs.whenFuture"));
  }

  const context = input.context.trim();
  if (context.length > CONTEXT_MAX)
    issues.push(t("today.obs.contextLong", { max: CONTEXT_MAX }));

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
export function draftIssues(
  d: ObservationDraft,
  timeZone: string,
  now: Date,
  t: TFunction = createT("en-IN"),
): string[] {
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
    t,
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
  return same ? [] : [t("today.obs.changed")];
}

export const fmtValue = (d: { valueRaw: string; unit: string }) => `${d.valueRaw.trim()} ${d.unit}`;
