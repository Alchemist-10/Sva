// Readings view (#139). Entries are grouped only for display; nothing is converted,
// rounded or merged across units, and no value is judged. The chart is a plain line
// of the user's own numbers: its axis comes from the data alone.
export type ReadingEntry = {
  metric: string;
  valueRaw: string;
  value: number | null;
  values: [number, number] | null;
  unit: string;
  measuredAt: string;
  context: string | null;
};

export type ReadingPoint = ReadingEntry & { at: number };

export type ReadingSeries = {
  key: string;
  metric: string;
  unit: string;
  points: ReadingPoint[];
  chartable: boolean;
};

export const MIN_CHART_POINTS = 3;

const normaliseMetric = (metric: string) => metric.trim().replace(/\s+/g, " ").toLocaleLowerCase();

export function groupReadings(entries: ReadingEntry[]): ReadingSeries[] {
  const byKey = new Map<string, { metric: string; unit: string; points: ReadingPoint[] }>();
  for (const e of entries) {
    const unit = e.unit.trim();
    const key = `${normaliseMetric(e.metric)}\u0000${unit}`;
    let group = byKey.get(key);
    if (!group) {
      group = { metric: e.metric.trim(), unit, points: [] };
      byKey.set(key, group);
    }
    group.points.push({ ...e, at: Date.parse(e.measuredAt) });
  }
  return [...byKey.entries()].map(([key, g]) => {
    const points = g.points.sort((a, b) => a.at - b.at);
    const singles = points.filter((p) => p.value !== null);
    const hasPair = points.some((p) => p.values !== null);
    return {
      key,
      metric: g.metric,
      unit: g.unit,
      points,
      chartable: !hasPair && singles.length >= MIN_CHART_POINTS,
    };
  });
}

export type ChartBox = { width: number; height: number; padding: number };
export type ChartMark = { x: number; y: number };
export type ChartGeometry = {
  path: string;
  marks: ChartMark[];
  min: number;
  max: number;
  firstAt: number;
  lastAt: number;
};

// Spacing is proportional to time; the value axis is the data range padded evenly.
// A flat series (min equals max) is drawn through the middle of the box.
export function chartGeometry(points: { at: number; value: number }[], box: ChartBox): ChartGeometry | null {
  if (points.length === 0) return null;
  const sorted = [...points].sort((a, b) => a.at - b.at);
  const innerW = box.width - box.padding * 2;
  const innerH = box.height - box.padding * 2;
  const t0 = sorted[0].at;
  const t1 = sorted[sorted.length - 1].at;
  const values = sorted.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const lo = span === 0 ? min - 1 : min - span * 0.1;
  const hi = span === 0 ? max + 1 : max + span * 0.1;
  const marks = sorted.map((p) => ({
    x: box.padding + (t1 === t0 ? innerW / 2 : ((p.at - t0) / (t1 - t0)) * innerW),
    y: box.padding + (1 - (p.value - lo) / (hi - lo)) * innerH,
  }));
  const path = marks.map((m, i) => `${i === 0 ? "M" : "L"}${m.x.toFixed(2)} ${m.y.toFixed(2)}`).join(" ");
  return { path, marks, min, max, firstAt: t0, lastAt: t1 };
}
