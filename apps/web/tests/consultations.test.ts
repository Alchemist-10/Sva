import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { ConsultationRepository } from "../lib/db/consultations";
import { openDb } from "../lib/db/idb";
import { ProfileRepository } from "../lib/db/profiles";
import { MemoryDraftStore } from "../lib/consultation/memoryStore";
import { DraftConflict, DraftNotFound, type DraftStore } from "../lib/consultation/model";
import { editSegment, segmentsFromText } from "../lib/consultation/segments";
import { matchingAnswers, semanticQuestionBatch, type VisitQuestion } from "../lib/consultation/questions";

const A = "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c01";
const B = "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c02";
const segs = (t: string) => {
  const r = segmentsFromText(t);
  if (!r.ok) throw new Error(r.error);
  return r.segments;
};
const input = (profileId = A) => ({
  profileId,
  source: "manual" as const,
  fixtureId: null,
  locale: "en-IN" as const,
  segments: segs("Take one tablet after breakfast.\n\nOkay."),
});

// Retained writes check the active profile (#71), so A is made active first.
const activeDb = async (f = new IDBFactory()) => {
  const db = await openDb(f);
  const p = new ProfileRepository(db);
  await p.seedDemo();
  await p.setActive(A);
  return db;
};

const stores: [string, () => Promise<DraftStore>][] = [
  ["IndexedDB (retained)", async () => new ConsultationRepository(await activeDb())],
  ["memory (not retained)", async () => new MemoryDraftStore()],
];

it("finds separate quotes for a follow-up and a negative instruction about a report in one paragraph", () => {
  const [paragraph] = segs("come next week, dont take the report with you we already have it");
  const [unrelated] = segs("We can review the prescription and your old notes.");
  expect(matchingAnswers("When should I come back?", [paragraph, unrelated])).toEqual([
    { segmentId: paragraph.id, text: "come next week," },
  ]);
  expect(matchingAnswers("Should I bring my previous report?", [paragraph, unrelated])).toEqual([
    { segmentId: paragraph.id, text: "dont take the report with you we already have it" },
  ]);
  expect(matchingAnswers("Should I bring my prescription?", [paragraph, unrelated])).toEqual([]);
});

it("answers report and timing questions separately when both mention the next visit", () => {
  const [paragraph] = segs("come back after a week is also fine , dont bring the report next time cz we already have it");
  const reportQuestion = "should i bring report on next visit?";
  const timingQuestion = "When should i come back for the follow up ?";
  expect(matchingAnswers(reportQuestion, [paragraph])).toEqual([
    { segmentId: paragraph.id, text: "dont bring the report next time cz we already have it" },
  ]);
  expect(matchingAnswers(timingQuestion, [paragraph])).toEqual([
    { segmentId: paragraph.id, text: "come back after a week is also fine ," },
  ]);
  expect(matchingAnswers(reportQuestion, segs("Come back after a week for the next visit."))).toEqual([]);
});

it("restricts a semantic report question to report evidence even if it mentions the next visit", () => {
  const [visit] = segs("Come back in two weeks for the next visit.");
  const [report] = segs("रिपोर्ट हमारे पास पहले से है।");
  const question: VisitQuestion = {
    id: crypto.randomUUID(), text: "Should I bring my report on the next visit?",
    locale: "en-IN", answerSegmentId: null,
  };
  expect(semanticQuestionBatch([question], [visit])).toBeNull();
  const batch = semanticQuestionBatch([question], [visit, report]);
  expect(batch?.request.questions).toEqual([{ text: question.text, candidates: [1] }]);
  expect(batch?.passages[1]).toEqual({ segmentId: report.id, text: report.text });
});

describe.each(stores)("%s draft store", (_, make) => {
  it("suggests answers from unknown speakers and requires explicit confirmation before saving one", async () => {
    const store = await make();
    const id = crypto.randomUUID();
    const { draft, revision } = await store.create({
      ...input(),
      questions: [{ id, text: "When should I come back?", locale: "en-IN" }],
      segments: segs("Come back in two weeks."),
    });
    const source = revision.segments[0];
    expect(draft.questions?.[0].answerSegmentId).toBeNull();
    expect(matchingAnswers("When should I come back?", revision.segments)[0]?.text).toBe("Come back in two weeks.");
    expect(matchingAnswers("Do I need to bring my previous report?", revision.segments)).toEqual([]);
    const echo = editSegment(source, "When should I come back", "unknown");
    expect(matchingAnswers("When should I come back?", [echo])).toEqual([]);
    await expect(store.setQuestionAnswer(A, draft.id, 1, id, { segmentId: source.id, confirmDoctor: false })).rejects.toThrow("Confirm");
    await expect(store.setQuestionAnswer(A, draft.id, 1, id, { segmentId: source.id, confirmDoctor: true, excerpt: "Come back next month." })).rejects.toThrow("does not match");
    await store.setQuestionAnswer(A, draft.id, 1, id, { segmentId: source.id, confirmDoctor: true, excerpt: source.text });
    expect((await store.list(A))[0].questions?.[0]).toMatchObject({ answerSegmentId: source.id, answerSpeakerConfirmed: true, answerExcerpt: source.text });
    expect((await store.revisions(A, draft.id))[0].segments[0]).toMatchObject({ speaker: "unknown", attributionSource: "none" });

    const patient = editSegment(source, source.text, "patient");
    await store.addRevision(A, draft.id, 1, [patient]);
    expect(matchingAnswers("When should I come back?", [patient])).toEqual([]);
    const cleared = (await store.list(A))[0].questions?.[0];
    expect(cleared?.answerSegmentId).toBeNull();
    expect(cleared?.answerSpeakerConfirmed).toBeUndefined();
    expect(cleared?.answerExcerpt).toBeUndefined();
    await expect(store.setQuestionAnswer(A, draft.id, 2, id, { segmentId: patient.id, confirmDoctor: true })).rejects.toThrow("Confirm");

    const doctor = editSegment(source, source.text, "doctor");
    await store.addRevision(A, draft.id, 2, [doctor]);
    expect(matchingAnswers("When should I come back?", [doctor])[0]?.text).toBe("Come back in two weeks.");
    expect(matchingAnswers("When should I come back?", [
      doctor, { ...doctor, id: crypto.randomUUID(), text: "Come back in three weeks." },
    ])).toHaveLength(2);
    const choice = { segmentId: doctor.id, confirmDoctor: false };
    await expect(store.setQuestionAnswer(B, draft.id, 3, id, choice)).rejects.toBeInstanceOf(DraftNotFound);
    await expect(store.setQuestionAnswer(A, draft.id, 1, id, choice)).rejects.toBeInstanceOf(DraftConflict);
    await store.setQuestionAnswer(A, draft.id, 3, id, choice);
    expect((await store.list(A))[0].questions?.[0].answerSegmentId).toBe(doctor.id);
    await store.setQuestionAnswer(A, draft.id, 3, id, null);
    expect((await store.list(A))[0].questions?.[0].answerSegmentId).toBeNull();
  });

  it("creates revision 1 as the original source and labels the source", async () => {
    const s = await make();
    const { draft, revision } = await s.create(input());
    expect(draft.retained).toBe(s.retained);
    expect(revision).toMatchObject({ revision: 1, source: "manual", profileId: A, locale: "en-IN" });
    expect(revision.segments.map((x) => [x.speaker, x.attributionSource, x.startMs])).toEqual([
      ["unknown", "none", null],
      ["unknown", "none", null],
    ]);
  });

  it("edits append a new revision and leave earlier ones unchanged", async () => {
    const s = await make();
    const { draft, revision } = await s.create(input());
    const edited = [editSegment(revision.segments[0], "Take one tablet after breakfast daily.", "doctor"), revision.segments[1]];
    const r2 = await s.addRevision(A, draft.id, 1, edited);
    expect(r2.revision).toBe(2);
    expect(r2.segments[0]).toMatchObject({ speaker: "doctor", attributionSource: "user_labeled", id: revision.segments[0].id });
    const all = await s.revisions(A, draft.id);
    expect(all.map((r) => r.revision)).toEqual([1, 2]);
    expect(all[0]).toEqual(revision);
    expect((await s.list(A))[0].latestRevision).toBe(2);
  });

  it("rejects a stale edit instead of overwriting", async () => {
    const s = await make();
    const { draft, revision } = await s.create(input());
    await s.addRevision(A, draft.id, 1, revision.segments);
    await expect(s.addRevision(A, draft.id, 1, revision.segments)).rejects.toBeInstanceOf(DraftConflict);
    expect((await s.revisions(A, draft.id)).length).toBe(2);
  });

  it("is profile-scoped", async () => {
    const s = await make();
    const { draft, revision } = await s.create(input(A));
    expect(await s.list(B)).toEqual([]);
    await expect(s.revisions(B, draft.id)).rejects.toBeInstanceOf(DraftNotFound);
    await expect(s.addRevision(B, draft.id, 1, revision.segments)).rejects.toBeInstanceOf(DraftNotFound);
    await expect(s.discard(B, draft.id)).rejects.toBeInstanceOf(DraftNotFound);
  });

  it("cancel discards the draft and all its revisions", async () => {
    const s = await make();
    const { draft, revision } = await s.create(input());
    await s.addRevision(A, draft.id, 1, revision.segments);
    await s.discard(A, draft.id);
    expect(await s.list(A)).toEqual([]);
    await expect(s.revisions(A, draft.id)).rejects.toBeInstanceOf(DraftNotFound);
  });

  it("rejects empty segments via the contract", async () => {
    const s = await make();
    const { draft, revision } = await s.create(input());
    await expect(s.addRevision(A, draft.id, 1, [{ ...revision.segments[0], text: "" }])).rejects.toThrow();
  });
});

describe("retention scope", () => {
  it("retained drafts survive a reload; session-only drafts do not", async () => {
    const f = new IDBFactory();
    const db1 = await activeDb(f);
    const kept = new ConsultationRepository(db1);
    const { draft } = await kept.create(input());
    const memory = new MemoryDraftStore();
    await memory.create(input());
    db1.close();

    const reloaded = new ConsultationRepository(await openDb(f));
    expect((await reloaded.list(A)).map((d) => d.id)).toEqual([draft.id]);
    expect(await new MemoryDraftStore().list(A)).toEqual([]);
  });

  it("a retained draft records its retain consent and discard removes it", async () => {
    const db = await activeDb();
    const repo = new ConsultationRepository(db);
    const { draft } = await repo.create(input());
    const count = (store: string) =>
      new Promise<number>((res) => {
        const r = db.transaction(store).objectStore(store).count();
        r.onsuccess = () => res(r.result);
      });
    const consent = await new Promise<Record<string, unknown>>((res) => {
      const r = db.transaction("consents").objectStore("consents").get(draft.consentId!);
      r.onsuccess = () => res(r.result);
    });
    expect(consent).toMatchObject({ scope: "retain", consultationId: draft.id, revokedAt: null });
    await repo.discard(A, draft.id);
    expect([await count("consultations"), await count("transcriptRevisions"), await count("consents")]).toEqual([0, 0, 0]);
  });

  it("upgrading a v1 database to the current version keeps existing profiles", async () => {
    const f = new IDBFactory();
    await new Promise<void>((resolve) => {
      const r = f.open("sva", 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("profiles", { keyPath: "id" });
        r.result.createObjectStore("meta", { keyPath: "key" });
      };
      r.onsuccess = () => {
        r.result.close();
        resolve();
      };
    });
    const db1 = await openDb(f);
    await new ProfileRepository(db1).seedDemo();
    db1.close();
    const db2 = await openDb(f);
    expect((await new ProfileRepository(db2).list()).length).toBe(2);
    expect([...db2.objectStoreNames].sort()).toEqual(["candidates", "consents", "consultations", "doseReports", "followUps", "measurementTasks", "medicationPlans", "meta", "observations", "profiles", "reminderPrefs", "snoozes", "symptoms", "transcriptRevisions", "inbox", "sharing", "documents", "documentBlobs", "bills", "refills", "civicCards", "emergencyCard"].sort());
  });
});

describe("semantic consultation answer candidates", () => {
  const followUp: VisitQuestion = {
    id: "f991d210-3b4f-4490-9f9f-50db6f818375", text: "When should I come back?",
    locale: "en-IN", answerSegmentId: null,
  };
  const report: VisitQuestion = {
    id: "a4859dbd-b859-4192-8271-0cfef587992e", text: "Should I bring my previous report?",
    locale: "en-IN", answerSegmentId: null,
  };
  const paragraph = (text: string, speaker: "unknown" | "patient" = "unknown") => ({
    id: "ce2a02b0-7427-49f4-a20e-3295db05221c", text, speaker,
    attributionSource: speaker === "patient" ? "user_labeled" as const : "none" as const,
    startMs: null, endMs: null,
  });

  it.each([
    "Follow-up ke liye do hafte baad aaiye.",
    "फ़ॉलो-अप के लिए दो हफ़्ते बाद आइए।",
    "कोलो अब के लिए दो हफ़्ते बाद आए",
    "कॉलो अब के लिए दो हफ्ते बाद आई",
  ])("offers the exact unlabeled quote for the timing question only", (text) => {
    const segment = paragraph(text);
    const result = semanticQuestionBatch([followUp, report], [segment]);
    expect(result?.questionIds).toEqual([followUp.id]);
    expect(result?.request).toEqual({ questions: [{ text: followUp.text, candidates: [0] }], passages: [text] });
    expect(result?.passages).toEqual([{ segmentId: segment.id, text }]);
  });

  it("excludes patient statements, echoed questions, and passages with no follow-up time", () => {
    expect(semanticQuestionBatch([followUp, report], [
      paragraph("Follow-up ke liye do hafte baad aaiye.", "patient"),
      paragraph("Should I bring my previous report?"),
      paragraph("We'll talk about follow-up."),
      paragraph("मेरी रिपोर्ट दो हफ्ते बाद आई"),
      paragraph("दो हफ्ते बाद दवा लेना शुरू करें"),
    ])).toBeNull();
  });
});
