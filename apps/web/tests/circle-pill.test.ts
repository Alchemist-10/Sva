import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StatusPillView } from "../components/circle/StatusPill";
import { ageLabel, doseCounts, isStale, pillModel } from "../lib/circle/pill";

// Synthetic people only; no real names or health values appear in these fixtures.
const SUBJECT_ID = "7d1f0c2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f";
const NOW = new Date("2026-12-10T12:00:00.000Z");
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60 * 1000).toISOString();

function dose(id: string, status: string) {
  return { occurrenceId: id, medicineLabel: "Sample tablet", slotTime: "08:00", status };
}

const summary = {
  schemaVersion: "1.0",
  subjectId: SUBJECT_ID,
  localDate: "2026-12-10",
  timezone: "Asia/Kolkata",
  generatedAt: minutesAgo(40),
  doses: [dose("o-1", "taken"), dose("o-2", "taken"), dose("o-3", "not_reported")],
  nextFollowUp: null,
  readings: null,
  emergencyCard: null,
};

function person(overrides: Record<string, unknown> = {}) {
  return {
    subjectId: SUBJECT_ID,
    displayName: "Sample Person",
    scopes: ["view_adherence", "view_summary"],
    summary,
    publishedAt: minutesAgo(40),
    stale: false,
    sosActive: false,
    ...overrides,
  } as never;
}

describe("doseCounts", () => {
  it("counts 2 taken of 3 with one not reported", () => {
    expect(doseCounts(summary as never)).toEqual({ taken: 2, skipped: 0, notReported: 1, total: 3 });
  });

  it("counts skipped toward the total but not toward taken", () => {
    const s = { ...summary, doses: [dose("a", "skipped"), dose("b", "taken")] };
    expect(doseCounts(s as never)).toEqual({ taken: 1, skipped: 1, notReported: 0, total: 2 });
  });

  it("does not count due or upcoming doses as reported", () => {
    const s = { ...summary, doses: [dose("a", "due"), dose("b", "upcoming")] };
    expect(doseCounts(s as never)).toEqual({ taken: 0, skipped: 0, notReported: 0, total: 2 });
  });

  it("returns null when there is no summary", () => {
    expect(doseCounts(null)).toBeNull();
  });
});

describe("isStale", () => {
  const at = (hours: number) => new Date(NOW.getTime() - hours * 60 * 60 * 1000).toISOString();

  it("is false just under 24 hours and true just over", () => {
    expect(isStale(new Date(NOW.getTime() - (24 * 60 - 1) * 60 * 1000).toISOString(), NOW)).toBe(false);
    expect(isStale(new Date(NOW.getTime() - (24 * 60 + 1) * 60 * 1000).toISOString(), NOW)).toBe(true);
    expect(isStale(at(25), NOW)).toBe(true);
  });

  it("is false when nothing has been published", () => {
    expect(isStale(null, NOW)).toBe(false);
  });
});

describe("ageLabel", () => {
  it("reads in English", () => {
    expect(ageLabel(minutesAgo(40), NOW, "en-IN")).toBe("40 minutes ago");
  });

  it("reads in Malayalam and Hindi", () => {
    const ml = ageLabel(minutesAgo(40), NOW, "ml-IN");
    const hi = ageLabel(minutesAgo(40), NOW, "hi-IN");
    expect(ml.length).toBeGreaterThan(0);
    expect(hi.length).toBeGreaterThan(0);
    expect(ml).not.toBe("40 minutes ago");
    expect(hi).not.toBe("40 minutes ago");
  });
});

describe("pillModel", () => {
  it("shows the count, age and a not-reported dot with text", () => {
    const model = pillModel(person(), NOW, "en-IN");
    expect(model.title).toBe("Sample Person");
    expect(model.countText).toBe("2 of 3 reported taken today");
    expect(model.ageText).toBe("Updated 40 minutes ago");
    expect(model.stale).toBe(false);
    expect(model.dot).toBe("not_reported");
    expect(model.dotText).toBe("Not reported");
  });

  it("shows no count without the adherence scope but keeps name and age", () => {
    const model = pillModel(person({ scopes: ["view_summary"] }), NOW, "en-IN");
    expect(model.countText).toBeNull();
    expect(model.dot).toBeNull();
    expect(model.title).toBe("Sample Person");
    expect(model.ageText).toBe("Updated 40 minutes ago");
  });

  it("marks a summary older than 24 hours as possibly out of date", () => {
    const model = pillModel(person({ publishedAt: minutesAgo(25 * 60) }), NOW, "en-IN");
    expect(model.stale).toBe(true);
    expect(model.staleText).toBe("May be out of date");
  });

  it("says no update yet when nothing was published", () => {
    const model = pillModel(person({ publishedAt: null, summary: null }), NOW, "en-IN");
    expect(model.ageText).toBe("No update yet");
    expect(model.stale).toBe(false);
    expect(model.countText).toBeNull();
  });

  it("shows SOS with visible text when a sos is active", () => {
    const model = pillModel(person({ sosActive: true }), NOW, "en-IN");
    expect(model.dot).toBe("sos");
    expect(model.dotText).toBe("SOS active");
  });

  it("builds one aria label for the whole pill", () => {
    const model = pillModel(person(), NOW, "en-IN");
    expect(model.ariaLabel).toBe(
      "Sample Person. 2 of 3 reported taken today. Updated 40 minutes ago. Not reported",
    );
  });
});

describe("StatusPillView", () => {
  const render = (props: Parameters<typeof StatusPillView>[0]) =>
    renderToStaticMarkup(createElement(StatusPillView, props));

  it("links to the person page as one element", () => {
    const html = render({ subjectId: SUBJECT_ID, model: pillModel(person(), NOW, "en-IN") });
    expect(html).toContain(`href="/person?id=${SUBJECT_ID}"`);
    expect(html).toContain("2 of 3 reported taken today");
    expect(html).toContain("Not reported");
    expect(html).not.toContain("May be out of date");
  });

  it("shows the stale words on a stale summary", () => {
    const html = render({
      subjectId: SUBJECT_ID,
      model: pillModel(person({ publishedAt: minutesAgo(25 * 60) }), NOW, "en-IN"),
    });
    expect(html).toContain("May be out of date");
  });

  it("omits the count when the adherence scope is missing", () => {
    const html = render({
      subjectId: SUBJECT_ID,
      model: pillModel(person({ scopes: ["view_summary"] }), NOW, "en-IN"),
    });
    expect(html).not.toContain("taken today");
    expect(html).toContain("Updated 40 minutes ago");
  });

  it("shows the SOS text next to its dot", () => {
    const html = render({
      subjectId: SUBJECT_ID,
      model: pillModel(person({ sosActive: true }), NOW, "en-IN"),
    });
    expect(html).toContain("SOS active");
  });
});
