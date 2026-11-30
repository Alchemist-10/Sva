// Real /v1/extract follow-up replies in English, Malayalam, Hindi and code-mix (#72),
// recorded by backend/tests/test_extract_followup.py. The client must accept every evidence span.
import type { TranscriptRevision } from "@sva/contracts";
import { describe, expect, it } from "vitest";
import { checkFollowUps, checkResponse } from "../lib/consultation/extract";
import { buildFollowUp } from "../lib/plan/followup";
import recorded from "./fixtures/extract-followups.json";

const WANT: Record<string, { exactDate: string; time: string; facility: string }> = {
  en: { exactDate: "2026-12-10", time: "10:00", facility: "City Clinic" },
  "en-weekday": { exactDate: "2026-12-07", time: "", facility: "" },
  "en-absolute": { exactDate: "2026-12-14", time: "16:00", facility: "OPD" },
  ml: { exactDate: "2026-12-14", time: "", facility: "" },
  "ml-month": { exactDate: "2026-12-30", time: "", facility: "" },
  "ml-weekday": { exactDate: "2026-12-07", time: "10:00", facility: "ജനറൽ ആശുപത്രിയിൽ" },
  "ml-absolute": { exactDate: "2026-12-14", time: "", facility: "" },
  hi: { exactDate: "2026-12-14", time: "", facility: "" },
  "hi-weekday": { exactDate: "2026-12-07", time: "10:00", facility: "सिटी अस्पताल" },
  "hi-days": { exactDate: "2026-12-10", time: "17:00", facility: "" },
  "hi-absolute": { exactDate: "2026-12-14", time: "", facility: "" },
  hinglish: { exactDate: "2026-12-14", time: "", facility: "" },
  manglish: { exactDate: "2026-12-14", time: "", facility: "" },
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

describe("checkFollowUps on recorded follow-up replies", () => {
  it("covers every target sentence", () => {
    expect(recorded.map((r) => r.key).sort()).toEqual(Object.keys(WANT).sort());
  });

  for (const r of recorded) {
    it(`accepts every evidence span for ${r.key}`, () => {
      const t = transcript(r);
      const { suggestions, dropped, skipped } = checkFollowUps(t, r.response, r.sessionLocalDate);
      expect(dropped).toBe(0);
      expect(skipped).toEqual([]);
      expect(suggestions).toHaveLength(1);
      const [s] = suggestions;
      expect(s.form).toMatchObject({ mode: "exact", consultationDate: r.sessionLocalDate, ...WANT[r.key] });
      const keys = ["date", ...(WANT[r.key].time ? ["time"] : []), ...(WANT[r.key].facility ? ["facility"] : [])];
      expect(Object.keys(s.evidence).sort()).toEqual(keys.sort());
      expect(s.ambiguous).toEqual([]);
      // The suggestion builds a valid follow-up with the suggested evidence; medication suggestions ignore it.
      const built = buildFollowUp("00000005-0000-4000-8000-000000000005", s.form, s.evidence);
      expect(built.success && built.data.date.value).toBe(WANT[r.key].exactDate);
      expect(checkResponse(t, r.response).suggestions).toEqual([]);
    });

    it(`drops ${r.key} when the date span is shifted by one code point`, () => {
      const reply = structuredClone(r.response);
      const c = reply.candidates[0] as { date: { evidence: { startChar: number; endChar: number } } };
      c.date.evidence.startChar += 1;
      c.date.evidence.endChar += 1;
      expect(checkFollowUps(transcript(r), reply, r.sessionLocalDate).dropped).toBe(1);
    });
  }

  it("lists an ambiguous date and leaves it empty", () => {
    const r = structuredClone(recorded[0]);
    const c = r.response.candidates[0] as { date: { status: string; value: string | null } };
    c.date.status = "ambiguous";
    c.date.value = null;
    const [s] = checkFollowUps(transcript(r), r.response, r.sessionLocalDate).suggestions;
    expect(s.form.exactDate).toBe("");
    expect(s.ambiguous).toEqual([{ field: "date", quote: "after 10 days" }]);
  });
});
