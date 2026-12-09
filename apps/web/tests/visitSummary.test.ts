import { cpLen, type TranscriptRevision } from "@sva/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newSegment } from "../lib/consultation/segments";
import { summarizeVisit, summaryCandidates } from "../lib/consultation/visitSummary";

const ID = "00000000-0000-4000-8000-000000000001";
const segment = newSegment("Do not bring the report. Come back on Tuesday. Take the medicine paracetamol.");
const patient = { ...newSegment("Bring your latest scan."), speaker: "patient" as const, attributionSource: "user_labeled" as const };
const transcript: TranscriptRevision = { consultationId: ID, profileId: ID, revision: 1, source: "manual", locale: "en-IN", segments: [segment, patient] };
const missing = { status: "missing", origin: "extraction", evidence: null, value: null };
function field(text: string, value = text) {
  const startChar = cpLen(segment.text.slice(0, segment.text.indexOf(text)));
  return { status: "present", origin: "extraction", evidence: { segmentId: segment.id, revision: 1, startChar, endChar: startChar + cpLen(text), quote: text }, value };
}
const extraction = {
  schemaVersion: "1.0", mode: "rules", requestId: ID, revision: 1, warnings: [],
  candidates: [
    { id: ID, kind: "medication", uncertainty: ["SPEAKER_UNKNOWN"], name: field("paracetamol"), strength: missing, dose: missing,
      frequency: missing, weekday: missing, mealTiming: missing, explicitTimes: missing, startDate: missing },
    { id: crypto.randomUUID(), kind: "follow_up", uncertainty: ["SPEAKER_UNKNOWN"], date: field("on Tuesday", "2026-12-15"), time: missing, facility: missing },
  ],
};

describe("visit summary", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps exact evidence and negation, and excludes a patient-labeled remark", () => {
    expect(summaryCandidates(transcript, extraction, "2026-12-09").map((items) => items.map(({ text }) => text)))
      .toEqual([["Take the medicine paracetamol."], ["Come back on Tuesday."], ["Do not bring the report."], [], []]);
  });

  it("rejects an E5 index from a different topic and preserves grounded quotes when it abstains", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(extraction))
      .mockResolvedValueOnce(Response.json({ matches: [null, 2, 2] }));
    vi.stubGlobal("fetch", fetchMock);
    const groups = await summarizeVisit(transcript, {
      sessionId: ID, consultationAt: "2026-12-09T00:00:00Z", timezone: "Asia/Kolkata", signal: new AbortController().signal,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/question-matches", expect.objectContaining({ method: "POST" }));
    expect(groups.map(({ label, quotes }) => [label, quotes[0].text])).toEqual([
      ["Medicines", "Take the medicine paracetamol."],
      ["Follow-up", "Come back on Tuesday."],
      ["Next steps", "Do not bring the report."],
    ]);
  });

  it("drops stale extraction evidence while keeping current transcript quotes", () => {
    expect(summaryCandidates({ ...transcript, revision: 2 }, extraction, "2026-12-09")
      .map((group) => group.map(({ text }) => text))).toEqual([[], [], ["Do not bring the report."], [], []]);
  });

  it("ranks exact test and course suggestions and filters questions, refusals, and unrelated actions", async () => {
    const visit = { ...transcript, segments: [
      newSegment("Please get a blood test before the next visit. Get a urine test. Finish the antibiotic course. Do not get a scan. Get a scan only if they ask. Should I get a CBC? Take a walk for two weeks."),
      { ...patient, text: "Get an ultrasound." },
    ] };
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ...extraction, candidates: [] }))
      .mockResolvedValueOnce(Response.json({ matches: [1, 2] }));
    vi.stubGlobal("fetch", fetchMock);
    const groups = await summarizeVisit(visit, {
      sessionId: ID, consultationAt: "2026-12-09T00:00:00Z", timezone: "Asia/Kolkata", signal: new AbortController().signal,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(groups.map(({ label, quotes }) => [label, quotes.map(({ text }) => text)])).toEqual([
      ["Test to arrange", ["Get a urine test.", "Please get a blood test before the next visit."]],
      ["Medicine course", ["Finish the antibiotic course."]],
    ]);
  });
});
