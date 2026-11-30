import type { TranscriptRevision } from "@sva/contracts";
import { CandidateRecord } from "@sva/contracts";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { MemoryDraftStore } from "../lib/consultation/memoryStore";
import type { DraftStore, StoredRevision } from "../lib/consultation/model";
import { editSegment, newSegment } from "../lib/consultation/segments";
import { ConsultationRepository } from "../lib/db/consultations";
import { DoseRepository } from "../lib/db/doses";
import { openDb } from "../lib/db/idb";
import { NoteRejected, NoteRepository } from "../lib/db/notes";
import { PlanRepository } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { buildProposal, candidateRecord, EMPTY_FORM, evidenceFromSelection, MED_FIELDS, type MedForm, type Verification } from "../lib/plan/medication";
import { buildNote, type NoteKind, noteBlockers, noteRecord } from "../lib/plan/note";
import { todaysOccurrences } from "../lib/plan/occurrences";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const DOCTOR = "Take metformin 500 milligram, one tablet after breakfast every day. Walk for thirty minutes daily.";
const PATIENT = "I already take metformin 500 milligram, one tablet after breakfast every day.";
const UNCLEAR = "Maybe stop the other tablet, we will see.";

async function world(retain: boolean) {
  const f = new IDBFactory();
  const db = await openDb(f);
  await new ProfileRepository(db).seedDemo();
  await new ProfileRepository(db).setActive(MEERA);
  const store: DraftStore = retain ? new ConsultationRepository(db) : new MemoryDraftStore();
  const { draft, revision } = await store.create({
    profileId: MEERA,
    source: "manual",
    fixtureId: null,
    locale: "en-IN",
    segments: [newSegment(DOCTOR), newSegment(PATIENT), newSegment(UNCLEAR)],
  });
  const [d, p, u] = revision.segments;
  const r2 = await store.addRevision(MEERA, draft.id, 1, [editSegment(d, DOCTOR, "doctor"), editSegment(p, PATIENT, "patient"), u]);
  const { savedAt: _s, ...t } = r2 as StoredRevision;
  void _s;
  return { f, db, store, draft, t: t as TranscriptRevision, notes: new NoteRepository(db), plans: new PlanRepository(db) };
}

const ev = (t: TranscriptRevision, seg: number, quote: string) => {
  const s = t.segments[seg];
  const at = s.text.indexOf(quote);
  return evidenceFromSelection(s.text, at, at + quote.length, s.id, t.revision)!;
};

function note(t: TranscriptRevision, seg: number, quote: string, kind: NoteKind, id = crypto.randomUUID()) {
  const e = ev(t, seg, quote);
  const p = buildNote(id, kind, e, t.segments[seg].speaker);
  if (!p.success) throw p.error;
  return noteRecord(t, p.data);
}

const count = (db: IDBDatabase, s: string) =>
  new Promise<number>((r) => (db.transaction(s).objectStore(s).count().onsuccess = (e) => r((e.target as IDBRequest<number>).result)));

describe("notes kept for review", () => {
  it("keeps lifestyle, patient and uncertain notes with provenance across reload; replay writes nothing", async () => {
    const w = await world(true);
    const life = note(w.t, 0, "Walk for thirty minutes daily.", "lifestyle");
    const pat = note(w.t, 1, PATIENT, "patient_statement");
    const unc = note(w.t, 2, UNCLEAR, "uncertain");
    expect(noteBlockers(w.t, "patient_statement", life.proposal.evidence)).toHaveLength(1);
    expect(noteBlockers(w.t, "patient_statement", pat.proposal.evidence)).toEqual([]);
    for (const r of [life, pat, unc]) expect((await w.notes.keep({ activeProfileId: MEERA, record: r, transcript: null })).created).toBe(true);
    const again = await w.notes.keep({ activeProfileId: MEERA, record: pat, transcript: null });
    expect(again).toEqual({ note: pat, created: false });
    expect(await count(w.db, "candidates")).toBe(3);
    w.db.close();

    const db = await openDb(w.f);
    const list = await new NoteRepository(db).list(MEERA, w.draft.id);
    expect(list).toHaveLength(3);
    const byKind = Object.fromEntries(list.map((n) => [n.proposal.noteKind, n]));
    expect(byKind.lifestyle).toMatchObject({ state: "needs_review", verification: null, attribution: "doctor", attributionSource: "user_labeled" });
    expect(byKind.lifestyle.proposal).toMatchObject({ text: "Walk for thirty minutes daily.", evidence: { revision: 2, quote: "Walk for thirty minutes daily." } });
    expect(byKind.patient_statement).toMatchObject({ attribution: "patient", attributionSource: "user_labeled", proposal: { text: PATIENT } });
    expect(byKind.uncertain).toMatchObject({ attribution: "unknown", attributionSource: "none", proposal: { text: UNCLEAR, uncertainty: ["SPEAKER_UNKNOWN"] } });
    expect(await new NoteRepository(db).list(ARJUN)).toEqual([]);
  });

  it("session-only draft: validates against the passed transcript and writes no transcript", async () => {
    const w = await world(false);
    const r = note(w.t, 0, "Walk for thirty minutes daily.", "lifestyle");
    await expect(w.notes.keep({ activeProfileId: MEERA, record: r, transcript: null })).rejects.toMatchObject({ reason: "transcript not available" });
    expect((await w.notes.keep({ activeProfileId: MEERA, record: r, transcript: w.t })).created).toBe(true);
    expect([await count(w.db, "consultations"), await count(w.db, "transcriptRevisions"), await count(w.db, "candidates")]).toEqual([0, 0, 1]);
  });

  const reject = async (w: Awaited<ReturnType<typeof world>>, record: unknown, reason: RegExp, active = MEERA) => {
    const p = w.notes.keep({ activeProfileId: active, record: record as never, transcript: null });
    await expect(p).rejects.toBeInstanceOf(NoteRejected);
    await expect(p).rejects.toMatchObject({ reason: expect.stringMatching(reason) });
    expect(await w.notes.list(MEERA)).toEqual([]);
    expect(await w.notes.list(ARJUN)).toEqual([]);
  };

  it("rejects wrong-profile, mislabeled, paraphrased and stale notes", async () => {
    const w = await world(true);
    const r = note(w.t, 2, UNCLEAR, "uncertain");
    await reject(w, r, /another profile/, ARJUN);
    await reject(w, { ...r, profileId: ARJUN }, /profile is not the active profile/, ARJUN);
    await new ProfileRepository(w.db).setActive(ARJUN);
    await reject(w, { ...r, profileId: ARJUN }, /consultation belongs to another profile/, ARJUN);
    await new ProfileRepository(w.db).setActive(MEERA);
    await reject(w, { ...r, profileId: "00000000-0000-4000-8000-000000000000" }, /profile does not exist/, "00000000-0000-4000-8000-000000000000");
    await reject(w, { ...r, proposal: { ...r.proposal, noteKind: "patient_statement" } }, /patient-labeled/);
    await reject(w, { ...r, attribution: "patient", attributionSource: "user_labeled" }, /speaker does not match/);
    await reject(w, { ...r, proposal: { ...r.proposal, text: "Stop the other tablet." } }, /exact quote/);
    await w.store.addRevision(MEERA, w.draft.id, 2, w.t.segments.map((s) => editSegment(s, s.text + " ", s.speaker)));
    await reject(w, r, /current transcript revision/);
  });
});

describe("patient comments and unresolved instructions never reach the plan or doses", () => {
  const FORM: MedForm = { ...EMPTY_FORM, name: "metformin", strengthValue: "500", doseValue: "1", frequency: "daily", mealRelation: "after", meal: "breakfast" };
  const ALL: Verification = { method: "prescription_checked", verifiedAt: "2026-11-30T10:00:00Z", attestedFields: [...MED_FIELDS] };
  const quotes = { name: "metformin", strength: "500 milligram", dose: "one tablet", frequency: "every day", mealTiming: "after breakfast" };

  // Both the doctor and the patient paragraph contain every quoted value.
  const medFrom = (t: TranscriptRevision, seg: number) => {
    const e = Object.fromEntries(Object.entries(quotes).map(([k, q]) => [k, ev(t, seg, q)]));
    const p = buildProposal("7a9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e10", FORM, e);
    if (!p.success) throw p.error;
    return p.data;
  };

  it("rejects every path and leaves medicationPlans and doseReports empty", async () => {
    const w = await world(true);
    const apply = (record: unknown) => w.plans.applyMedication({ activeProfileId: MEERA, record: record as never, transcript: null });
    const no = (record: unknown, reason: RegExp) => expect(apply(record)).rejects.toMatchObject({ name: "ApplyRejected", reason: expect.stringMatching(reason) });

    // A patient comment phrased like a schedule: attributed to the patient, never the clinician.
    const fromPatient = medFrom(w.t, 1);
    const pr = candidateRecord(w.t, fromPatient, 1, ALL);
    expect(pr.attribution).toBe("unknown");
    await no(pr, /attributed to the clinician/);
    await no({ ...pr, attribution: "patient", attributionSource: "user_labeled" }, /attributed to the clinician/);
    await no({ ...pr, attribution: "doctor", attributionSource: "user_labeled" }, /clinician-labeled segment/);

    // A note, as kept and as a forged "verified" record.
    const pat = note(w.t, 1, PATIENT, "patient_statement");
    await w.notes.keep({ activeProfileId: MEERA, record: pat, transcript: null });
    await no(pat, /only a verified medication/);
    const forged = { ...pat, state: "verified", verification: ALL };
    expect(CandidateRecord.safeParse(forged).error?.issues[0]?.message).toBe("notes are kept for review and cannot be verified into the plan");
    await no(forged, /cannot be verified/);
    await no({ ...forged, attribution: "doctor" }, /cannot be verified/);
    await expect(w.notes.keep({ activeProfileId: MEERA, record: forged as never, transcript: null })).rejects.toMatchObject({ reason: expect.stringMatching(/cannot be verified/) });

    // Unresolved instructions from the clinician: unsupported schedule, or an ambiguous field.
    const doc = medFrom(w.t, 0);
    const ok = candidateRecord(w.t, doc, 1, ALL);
    expect(ok.attribution).toBe("doctor");
    await no({ ...ok, proposal: { ...doc, uncertainty: ["UNSUPPORTED_SCHEDULE"] } }, /unsupported instructions stay pending/);
    await no({ ...ok, proposal: { ...doc, dose: { status: "ambiguous", origin: "user_edit", evidence: doc.dose.evidence, value: null } } }, /ambiguous field/);

    expect([await count(w.db, "medicationPlans"), await count(w.db, "doseReports")]).toEqual([0, 0]);
    const active = await w.plans.listActive(MEERA);
    expect(active).toEqual([]);
    const doses = new DoseRepository(w.db);
    expect(todaysOccurrences(active, await doses.reports(MEERA), await doses.reminderPrefs(MEERA), new Date("2026-11-30T05:00:00Z"), "Asia/Kolkata")).toEqual([]);
    expect((await w.notes.list(MEERA)).map((n) => n.state)).toEqual(["needs_review"]);
  });

  it("control: the same schedule from the doctor-labeled paragraph does apply", async () => {
    const w = await world(true);
    const res = await w.plans.applyMedication({ activeProfileId: MEERA, record: candidateRecord(w.t, medFrom(w.t, 0), 1, ALL), transcript: null });
    expect(res.created).toBe(true);
  });
});
