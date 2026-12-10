"use client";

import { useLocale, useT } from "@/lib/i18n/context";
import { formatDate } from "@/lib/i18n/t";
import { chartGeometry, type ReadingPoint } from "@/lib/plan/readings";
import styles from "./readings.module.css";

// The plot box leaves room under it for the minimum value and the date labels.
const PLOT = { width: 320, height: 142, padding: 14 };
const VIEW_HEIGHT = 176;

export function ReadingChart({ metric, unit, points, timeZone }: { metric: string; unit: string; points: ReadingPoint[]; timeZone: string }) {
  const t = useT();
  const locale = useLocale();
  const singles = points.flatMap((p) => (p.value === null ? [] : [{ ...p, value: p.value }]));
  const geo = chartGeometry(
    singles.map((p) => ({ at: p.at, value: p.value })),
    PLOT,
  );
  if (!geo) return null;
  const minPoint = singles.find((p) => p.value === geo.min);
  const maxPoint = singles.find((p) => p.value === geo.max);
  const first = formatDate(new Date(geo.firstAt), locale, timeZone);
  const last = formatDate(new Date(geo.lastAt), locale, timeZone);

  return (
    <svg className={styles.chart} viewBox={`0 0 ${PLOT.width} ${VIEW_HEIGHT}`} role="img" aria-label={t("readings.chart.label", { metric, unit, count: singles.length })} focusable="false">
      <path className={styles.line} d={geo.path} />
      {geo.marks.map((m, i) => (
        <circle key={i} className={styles.dot} cx={m.x} cy={m.y} r={3} />
      ))}
      <text className={styles.label} x={PLOT.padding} y={12}>{maxPoint?.valueRaw} {unit}</text>
      <text className={styles.label} x={PLOT.padding} y={144}>{minPoint?.valueRaw} {unit}</text>
      <text className={styles.label} x={PLOT.padding} y={170}>{first}</text>
      <text className={styles.label} x={PLOT.width - PLOT.padding} y={170} textAnchor="end">{last}</text>
    </svg>
  );
}
