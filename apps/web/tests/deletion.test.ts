import type { TranscriptRevision } from "@sva/contracts";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StoredRevision } from "../lib/consultation/model";
import { editSegment, newSegment } from "../lib/consultation/segments";
import { ConsultationRepository } from "../lib/db/consultations";
import { confirmDeletion, DELETION_STORES, DeletionRejected, DeletionRepository, type DeletionScope } from "../lib/db/deletion";
import { DoseRepository } from "../lib/db/doses";
import { EXPORT_STORES } from "../lib/db/export";
import { DEVICE_ID_KEY, openDb } from "../lib/db/idb";
import { WIPE_STORES } from "../lib/db/deletion";
import { NoteRepository } from "../lib/db/notes";
import { ObservationRepository } from "../lib/db/observations";
import { type MedicationPlan, PlanRepository } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { SymptomRepository } from "../lib/db/symptoms";
import { buildProposal, candidateRecord, EMPTY_FORM, evidenceFromSelection, type MedField, MED_FIELDS, type MedForm } from "../lib/plan/medication";
import { buildNote, noteRecord } from "../lib/plan/note";
import { draftObservation } from "../lib/plan/observation";
import { todaysOccurrences } from "../lib/plan/occurrences";
import { draftSymptom } from "../lib/plan/symptom";
import { SessionManager, StaleSessionError } from "../lib/session/session";

const [A, B] = DEMO_PROFILES.map((p) => p.id);
const TZ = "Asia/Kolkata";
const NOW = new Date("2026-11-30T04:30:00Z"); // 10:00 in Kolkata
const CLOCK = () => NOW;

const DOCTOR = "Continue metformin 500 milligram tablets. Take one tablet after breakfast every day.";
const ADVICE = "Walk for thirty minutes every evening.";
const FORM: MedForm = { ...EMPTY_FORM, name: "metformin", strengthValue: "500", doseValue: "1", frequency: "daily", mealRelation: "after", meal: "breakfast" };
const QUOTES: Partial<Record<MedField, string>> = { name: "metformin", strength: "500 milligram", dose: "one tablet", frequency: "every day", mealTiming: "after breakfast" };
const verification = { method: "prescription_checked" as const, verifiedAt: "2026-11-30T04:00:00Z", attestedFields: ["metric"] };

const put = (db: IDBDatabase, store: string, row: unknown) =>
  new Promise<void>((resolve, reject) => {
    const t = db.transaction(store, "readwrite");
    t.objectStore(store).put(row);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });

function withoutDevice(d: Record<string, unknown[]>): string {
  const id = (d.meta.find((m) => (m as { key: string }).key === DEVICE_ID_KEY) as { value: string } | undefined)?.value;
  const s = JSON.stringify(d);
  return id ? s.split(id).join("DEVICE") : s;
}

async function dump(db: IDBDatabase) {
  const out: Record<string, unknown[]> = {};
  for (const name of Array.from(db.objectStoreNames)) {
    out[name] = await new Promise<unknown[]>((resolve) => {
      const r = db.transaction(name, "readonly").objectStore(name).getAll();
      r.onsuccess = () => resolve(r.result);
    });
  }
  return out;
}

const transcriptOf = (r: StoredRevision): TranscriptRevision => {
  const { savedAt: _s, ...t } = r;
  void _s;
  return t as TranscriptRevision;
};

function medicationRecord(t: TranscriptRevision, id: string) {
  const seg = t.segments[0];
  const evidence = Object.fromEntries(
    Object.entries(QUOTES).map(([k, q]) => {
      const i = seg.text.indexOf(q!);
      return [k, evidenceFromSelection(seg.text, i, i + q!.length, seg.id, t.revision)!];
    }),
  );
  const p = buildProposal(id, FORM, evidence);
  if (!p.success) throw p.error;
  return candidateRecord(t, p.data, 1, { method: "prescription_checked", verifiedAt: NOW.toISOString(), attestedFields: [...MED_FIELDS] });
}

// Two profiles with rows in every store, written through the repositories where
// one exists (consultation, revisions, consent, applied candidate, plan, note,
// dose report, observation, symptom) and directly otherwise.
async function seed() {
  const db = await openDb(new IDBFactory());
  const profiles = new ProfileRepository(db, CLOCK);
  await profiles.seedDemo();
  const consultations = new ConsultationRepository(db, CLOCK);
  const plans = new PlanRepository(db, CLOCK);
  const notes = new NoteRepository(db);
  const doses = new DoseRepository(db);
  const observations = new ObservationRepository(db);
  const symptoms = new SymptomRepository(db);
  const ids: Record<string, { consultation: string; other: string; plan: MedicationPlan }> = {};
  for (const [pid, n] of [[A, "1"], [B, "2"]] as const) {
    await profiles.setActive(pid);
    const { draft, revision } = await consultations.create({ profileId: pid, source: "manual", fixtureId: null, locale: "en-IN", segments: [newSegment(DOCTOR), newSegment(ADVICE)] });
    const r2 = await consultations.addRevision(pid, draft.id, 1, revision.segments.map((s) => editSegment(s, s.text, "doctor")));
    const t = transcriptOf(r2 as StoredRevision);
    const { plan } = await plans.applyMedication({ activeProfileId: pid, record: medicationRecord(t, `8b9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e1${n}`), transcript: null });
    const seg = t.segments[1];
    const note = buildNote(`6b9e2c1e-0b7d-4e57-9a43-3c5f1d2b8e1${n}`, "lifestyle", evidenceFromSelection(seg.text, 0, seg.text.length, seg.id, t.revision)!, "doctor");
    if (!note.success) throw note.error;
    await notes.keep({ activeProfileId: pid, record: noteRecord(t, note.data), transcript: null });
    await put(db, "candidates", { profileId: pid, consultationId: draft.id, version: 1, state: "needs_review", proposal: { id: `unapplied-${n}`, kind: "medication" } });
    const quotes = [{ field: "date", quote: "two weeks", segmentId: seg.id, startChar: 0, endChar: 9 }];
    await put(db, "followUps", { id: `f-${n}:v1`, profileId: pid, consultationId: draft.id, status: "reminder", verification, provenance: { transcriptRetained: true, quotes } });
    await put(db, "measurementTasks", { id: `m-${n}:v1`, profileId: pid, consultationId: draft.id, status: "active", verification, provenance: { transcriptRetained: true, quotes } });
    const occ = todaysOccurrences([plan], [], {}, NOW, TZ)[0];
    await doses.report({ activeProfileId: pid, occurrenceId: occ.id, status: "taken", now: NOW });
    await put(db, "reminderPrefs", { key: `${plan.id}:after-breakfast`, profileId: pid, planId: plan.id, slot: "after-breakfast", time: "09:30" });
    await put(db, "snoozes", { id: `${plan.id}:2026-11-29:after-breakfast`, profileId: pid, planId: plan.id });
    const obs = draftObservation({ metric: "weight", taskId: null, valueRaw: "61", unit: "kg", unitOther: "", date: "2026-11-30", time: "07:15", context: "", timeZone: TZ }, NOW);
    const sym = draftSymptom({ text: "Mild headache", onset: { kind: "today" }, now: NOW, timeZone: TZ });
    if (!obs.ok || sym.kind !== "draft") throw new Error("fixture");
    await observations.record({ activeProfileId: pid, draft: obs.draft, id: crypto.randomUUID(), now: NOW });
    await symptoms.record({ activeProfileId: pid, draft: sym.draft, id: crypto.randomUUID(), now: NOW });
    // A second kept consultation with nothing applied from it.
    const other = await consultations.create({ profileId: pid, source: "manual", fixtureId: null, locale: "en-IN", segments: [newSegment("Second visit.")] });
    ids[pid] = { consultation: draft.id, other: other.draft.id, plan };
  }
  await profiles.setActive(A);
  return { db, ids, repo: new DeletionRepository(db, CLOCK), profiles };
}

type Dump = Awaited<ReturnType<typeof dump>>;
const owned = (d: Dump, pid: string, cids: string[]) =>
  Object.fromEntries(
    Object.entries(d).map(([s, rows]) => [
      s,
      rows.filter((r) => {
        const x = r as { id?: string; profileId?: string; consultationId?: string; value?: string };
        return x.profileId === pid || x.id === pid || x.value === pid || cids.includes(x.consultationId ?? "");
      }),
    ]),
  );
const total = (d: Dump) => Object.values(d).reduce((n, r) => n + r.length, 0);

afterEach(() => vi.restoreAllMocks());

describe("deletion scope (#28)", () => {
  it("covers every profile-scoped store in idb.ts", async () => {
    const db = await openDb(new IDBFactory());
    const all = Array.from(db.objectStoreNames).sort();
    expect([...WIPE_STORES].sort()).toEqual(all);
    for (const { store, via } of EXPORT_STORES) {
      const idx = Array.from(db.transaction(store, "readonly").objectStore(store).indexNames);
      expect(idx, store).toContain(via === "profileId" ? "profileId" : "consultationId");
    }
  });

  it("preview counts equal the rows actually removed and writes nothing", async () => {
    const { db, ids, repo } = await seed();
    const before = await dump(db);
    const p = await repo.preview({ kind: "profile", profileId: A });
    expect(await dump(db)).toEqual(before);
    expect(p.profileName).toBe("Meera");
    expect(p.otherProfiles).toEqual(["Arjun"]);
    expect(p.counts).toEqual({
      profiles: 1,
      meta: 1,
      consultations: 2,
      transcriptRevisions: 3,
      consents: 2,
      candidates: 3,
      medicationPlans: 1,
      followUps: 1,
      measurementTasks: 1,
      doseReports: 1,
      reminderPrefs: 1,
      snoozes: 1,
      observations: 1,
      symptoms: 1,
      sharing: 0,
    });
    expect(p.notes).toBe(1);
    const mine = owned(before, A, [ids[A].consultation, ids[A].other]);
    for (const s of DELETION_STORES) expect(p.counts[s], s).toBe(mine[s].length);
    await repo.remove(p, A);
    const after = await dump(db);
    expect(total(before) - total(after)).toBe(Object.values(p.counts).reduce((a, b) => a + b, 0));
  });
});

describe("delete one consultation", () => {
  it("removes revisions, consent and unapplied candidates and keeps applied plans with quotes", async () => {
    const { db, ids, repo } = await seed();
    const cid = ids[A].consultation;
    const before = await dump(db);
    const p = await repo.preview({ kind: "consultation", profileId: A, consultationId: cid });
    expect(p.counts).toMatchObject({ consultations: 1, transcriptRevisions: 2, consents: 1, candidates: 2, medicationPlans: 0, profiles: 0, meta: 0 });
    expect(p.notes).toBe(1);
    expect(p.keptInstructions).toBe(3);
    await repo.remove(p, A);
    const after = await dump(db);
    for (const s of ["consultations", "transcriptRevisions", "consents"] as const)
      expect(after[s].filter((r) => (r as { id?: string; consultationId?: string }).consultationId === cid || (r as { id?: string }).id === cid), s).toEqual([]);
    const cands = after.candidates.filter((r) => (r as { consultationId: string }).consultationId === cid);
    expect(cands.map((r) => (r as { state: string }).state)).toEqual(["applied"]);
    for (const s of ["medicationPlans", "followUps", "measurementTasks", "doseReports", "reminderPrefs", "snoozes", "observations", "symptoms"] as const)
      expect(after[s], s).toEqual(before[s]);
    const plan = after.medicationPlans.find((r) => (r as MedicationPlan).consultationId === cid) as MedicationPlan;
    expect(plan.provenance.quotes.map((q) => q.quote)).toContain("metformin");
    // No orphaned revision or consent anywhere.
    const cids = new Set(after.consultations.map((r) => (r as { id: string }).id));
    for (const s of ["transcriptRevisions", "consents"] as const) for (const r of after[s]) expect(cids.has((r as { consultationId: string }).consultationId)).toBe(true);
    // The other consultation and the other profile are untouched.
    expect(owned(after, B, [ids[B].consultation, ids[B].other])).toEqual(owned(before, B, [ids[B].consultation, ids[B].other]));
    expect(after.consultations.some((r) => (r as { id: string }).id === ids[A].other)).toBe(true);
  });

  it("refuses a consultation of another profile", async () => {
    const { repo } = await seed();
    await expect(repo.preview({ kind: "consultation", profileId: A, consultationId: "00000000-0000-4000-8000-000000000000" })).rejects.toBeInstanceOf(DeletionRejected);
  });
});

describe("delete a profile", () => {
  it("removes every linked row in every store and leaves the other profile byte-identical", async () => {
    const { db, ids, repo, profiles } = await seed();
    const before = await dump(db);
    await repo.remove(await repo.preview({ kind: "profile", profileId: A }), A);
    const after = await dump(db);
    const text = JSON.stringify(after);
    for (const id of [A, ids[A].consultation, ids[A].other]) expect(text).not.toContain(id);
    // The device id is not profile data and stays for the next profile on this device.
    const meta = before.meta.filter((m) => (m as { key: string }).key === DEVICE_ID_KEY);
    expect(meta).toHaveLength(1);
    expect(after).toEqual({ ...owned(before, B, [ids[B].consultation, ids[B].other]), meta });
    expect(JSON.stringify(after)).toBe(JSON.stringify({ ...owned(before, B, [ids[B].consultation, ids[B].other]), meta }));
    // No active profile afterwards: the next one is chosen explicitly.
    expect(await profiles.getActive()).toBeNull();
    expect((await profiles.list()).map((p) => p.id)).toEqual([B]);
  });

  it("rolls back everything when one store fails mid-transaction", async () => {
    const { db, repo } = await seed();
    const before = await dump(db);
    const p = await repo.preview({ kind: "profile", profileId: A });
    const orig = IDBObjectStore.prototype.delete;
    vi.spyOn(IDBObjectStore.prototype, "delete").mockImplementation(function (this: IDBObjectStore, k: IDBValidKey | IDBKeyRange) {
      if (this.name === "observations") throw new Error("disk full");
      return orig.call(this, k);
    });
    await expect(repo.remove(p, A)).rejects.toThrow("disk full");
    vi.restoreAllMocks();
    expect(await dump(db)).toEqual(before);
  });

  it("refuses when the rows changed since the preview", async () => {
    const { db, repo } = await seed();
    const p = await repo.preview({ kind: "profile", profileId: A });
    await put(db, "symptoms", { id: "late", profileId: A });
    const before = await dump(db);
    await expect(repo.remove(p, A)).rejects.toMatchObject({ reason: "changed" });
    expect(await dump(db)).toEqual(before);
  });

  it("ignores a coach dismissal made between preview and confirm", async () => {
    const { db, repo } = await seed();
    const p = await repo.preview({ kind: "profile", profileId: A });
    await put(db, "meta", { key: "coachDismissed:x", value: true });
    await expect(repo.remove(p, A)).resolves.toBeDefined();
  });
});

describe("reset demo", () => {
  it("yields exactly the fresh seeded state", async () => {
    const { db, repo } = await seed();
    const p = await repo.preview({ kind: "reset" });
    expect(p.removedProfiles).toEqual(["Meera", "Arjun"]);
    await repo.remove(p, A);
    const fresh = await openDb(new IDBFactory());
    const fp = new ProfileRepository(fresh, CLOCK);
    await fp.seedDemo();
    await fp.setActive(DEMO_PROFILES[0].id);
    // Each database mints its own random device id; everything else is identical.
    expect(withoutDevice(await dump(db))).toBe(withoutDevice(await dump(fresh)));
  });

  it("still deletes coach dismissals on reset", async () => {
    const { db, repo } = await seed();
    const p = await repo.preview({ kind: "reset" });
    await put(db, "meta", { key: "coachDismissed:x", value: true });
    await repo.remove(p, A);
    expect(JSON.stringify(await dump(db))).not.toContain("coachDismissed");
  });

  it("works from an empty database with no active profile", async () => {
    const db = await openDb(new IDBFactory());
    const repo = new DeletionRepository(db, CLOCK);
    const m = new SessionManager(null);
    await confirmDeletion(m, m.current(), async () => repo.remove(await repo.preview({ kind: "reset" }), null));
    expect((await new ProfileRepository(db).getActive())?.displayName).toBe("Meera");
  });
});

describe("sessions (#26)", () => {
  const scopes = (cid: string): DeletionScope[] => [
    { kind: "profile", profileId: A },
    { kind: "consultation", profileId: A, consultationId: cid },
    { kind: "reset" },
  ];

  it("a delete prepared under A is refused after a switch and writes nothing", async () => {
    const { db, ids, repo, profiles } = await seed();
    for (const scope of scopes(ids[A].consultation)) {
      const m = new SessionManager(A);
      const prepared = m.current();
      const p = await repo.preview(scope);
      await profiles.setActive(B);
      m.switchTo(B);
      const before = await dump(db);
      await expect(confirmDeletion(m, prepared, (pid) => repo.remove(p, pid))).rejects.toBeInstanceOf(StaleSessionError);
      expect(await dump(db)).toEqual(before);
      await profiles.setActive(A);
    }
    // The repository refuses a profile that is no longer the active one, even if called directly.
    const p = await repo.preview({ kind: "profile", profileId: A });
    await profiles.setActive(B);
    await expect(repo.remove(p, A)).rejects.toMatchObject({ reason: "not_active" });
    await expect(repo.remove(p, B)).rejects.toMatchObject({ reason: "not_active" });
  });

  it("cancels in-flight work for the profile before deleting, then deletes for that profile", async () => {
    const { repo, profiles } = await seed();
    const m = new SessionManager(A);
    const s = m.current();
    const inflight = s.signal;
    const seen: (string | null)[] = [];
    await confirmDeletion(m, s, async (pid) => {
      seen.push(pid);
      expect(inflight.aborted).toBe(true);
      return repo.remove(await repo.preview({ kind: "profile", profileId: A }), pid);
    });
    expect(seen).toEqual([A]);
    expect(m.isCurrent(s)).toBe(false);
    expect(await profiles.get(A)).toBeNull();
  });
});
