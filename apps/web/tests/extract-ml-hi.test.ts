// Real /v1/extract replies for the Malayalam, Hindi and code-mix target sentences (#32),
// recorded by backend/tests/test_extract_indic.py. The client must accept every evidence span.
import type { TranscriptRevision } from "@sva/contracts";
import { describe, expect, it } from "vitest";
import { checkResponse } from "../lib/consultation/extract";
import recorded from "./fixtures/extract-ml-hi.json";

const NAMES: Record<string, string> = {
  ml: "മെറ്റ്ഫോർമിൻ",
  hi: "मेटफॉर्मिन",
  hinglish: "Metformin",
  manglish: "Metformin",
  "ml-zwj-digits": "മെറ്റ്ഫോര്‍മിന്‍",
  "hi-nukta-digits": "मेटफॉर्मिन",
};

function transcript(r: (typeof recorded)[number]): TranscriptRevision {
  return {
    consultationId: "00000003-0000-4000-8000-000000000003",
    profileId: "00000004-0000-4000-8000-000000000004",
    revision: r.revision,
    source: "manual",
    locale: r.locale as TranscriptRevision["locale"],
    segments: r.segments as TranscriptRevision["segments"],
  };
}

describe("checkResponse on recorded Malayalam and Hindi replies", () => {
  it("covers every target sentence", () => {
    expect(recorded.map((r) => r.key).sort()).toEqual(Object.keys(NAMES).sort());
  });

  for (const r of recorded) {
    it(`accepts every evidence span for ${r.key}`, () => {
      const { suggestions, dropped, skipped } = checkResponse(transcript(r), r.response);
      expect(dropped).toBe(0);
      expect(skipped).toEqual([]);
      expect(suggestions).toHaveLength(1);
      const [s] = suggestions;
      expect(s.form).toMatchObject({ name: NAMES[r.key], strengthValue: "500", strengthUnit: "mg", doseValue: "1", doseUnit: "tablet", frequency: "daily", mealRelation: "after", meal: "breakfast" });
      expect(Object.keys(s.evidence).sort()).toEqual(["dose", "frequency", "mealTiming", "name", "strength"]);
      expect(s.ambiguous).toEqual([]);
    });

    it(`drops ${r.key} when a span is shifted by one code point`, () => {
      const reply = structuredClone(r.response);
      const ev = reply.candidates[0].strength.evidence!;
      ev.startChar += 1;
      ev.endChar += 1;
      expect(checkResponse(transcript(r), reply).dropped).toBe(1);
    });
  }
});
