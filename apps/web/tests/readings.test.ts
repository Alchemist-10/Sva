import { describe, expect, it } from "vitest";
import { chartGeometry, groupReadings, type ReadingEntry } from "../lib/plan/readings";

const entry = (p: Partial<ReadingEntry> = {}): ReadingEntry => ({
  metric: "fasting glucose",
  valueRaw: "130",
  value: 130,
  values: null,
  unit: "mg/dL",
  measuredAt: "2026-11-30T07:15:00+05:30",
  context: null,
  ...p,
});

describe("groupReadings", () => {
  it("keeps two metrics in two units as separate series", () => {
    const series = groupReadings([
      entry({ metric: "glucose", unit: "mg/dL" }),
      entry({ metric: "glucose", unit: "mmol/L", valueRaw: "7.2", value: 7.2 }),
    ]);
    expect(series).toHaveLength(2);
    expect(series.map((s) => s.unit).sort()).toEqual(["mg/dL", "mmol/L"]);
  });

  it("merges case and spacing variants of a metric only when the unit is identical", () => {
    const series = groupReadings([
      entry({ metric: "Fasting  Glucose", unit: "mg/dL" }),
      entry({ metric: "fasting glucose", unit: "mg/dL" }),
      entry({ metric: "fasting glucose", unit: "MG/DL" }),
    ]);
    expect(series).toHaveLength(2);
    const merged = series.find((s) => s.unit === "mg/dL");
    expect(merged?.points).toHaveLength(2);
    expect(merged?.metric).toBe("Fasting  Glucose");
  });

  it("marks a series chartable only with 3 or more single-number entries", () => {
    const two = groupReadings([entry(), entry({ measuredAt: "2026-12-01T07:15:00+05:30" })]);
    expect(two[0].chartable).toBe(false);
    const three = groupReadings([
      entry(),
      entry({ measuredAt: "2026-12-01T07:15:00+05:30" }),
      entry({ measuredAt: "2026-12-02T07:15:00+05:30" }),
    ]);
    expect(three[0].chartable).toBe(true);
  });

  it("lists a pair reading but does not chart it", () => {
    const series = groupReadings([
      entry({ metric: "blood pressure", unit: "mmHg", valueRaw: "120/80", value: null, values: [120, 80] }),
      entry({ metric: "blood pressure", unit: "mmHg", valueRaw: "118/76", value: null, values: [118, 76], measuredAt: "2026-12-01T07:15:00+05:30" }),
      entry({ metric: "blood pressure", unit: "mmHg", valueRaw: "119/78", value: null, values: [119, 78], measuredAt: "2026-12-02T07:15:00+05:30" }),
    ]);
    expect(series[0].points).toHaveLength(3);
    expect(series[0].chartable).toBe(false);
  });

  it("sorts points by measuredAt using Date.parse, not string order", () => {
    const series = groupReadings([
      entry({ measuredAt: "2026-11-30T05:00:00Z", valueRaw: "late", value: 1 }),
      entry({ measuredAt: "2026-11-30T10:00:00+05:30", valueRaw: "early", value: 2 }),
    ]);
    expect(series[0].points.map((p) => p.valueRaw)).toEqual(["early", "late"]);
  });

  it("keeps valueRaw and unit exactly as entered", () => {
    const series = groupReadings([entry({ valueRaw: " 130.0 ", value: 130, unit: "mg/dL" })]);
    expect(series[0].points[0].valueRaw).toBe(" 130.0 ");
    expect(series[0].unit).toBe("mg/dL");
  });
});

describe("chartGeometry", () => {
  const box = { width: 300, height: 120, padding: 12 };

  it("draws a flat line with no NaN when all values are equal", () => {
    const g = chartGeometry(
      [
        { at: Date.parse("2026-11-30T00:00:00Z"), value: 5 },
        { at: Date.parse("2026-12-01T00:00:00Z"), value: 5 },
        { at: Date.parse("2026-12-02T00:00:00Z"), value: 5 },
      ],
      box,
    );
    expect(g).not.toBeNull();
    expect(g!.path).not.toMatch(/NaN/);
    expect(new Set(g!.marks.map((m) => m.y)).size).toBe(1);
  });

  it("spaces points in proportion to the time between them", () => {
    const g = chartGeometry(
      [
        { at: Date.parse("2026-11-30T00:00:00Z"), value: 1 },
        { at: Date.parse("2026-12-01T00:00:00Z"), value: 2 },
        { at: Date.parse("2026-12-04T00:00:00Z"), value: 3 },
      ],
      box,
    );
    const [a, b, c] = g!.marks;
    expect(b.x - a.x).toBeCloseTo((c.x - a.x) / 4);
  });
});
