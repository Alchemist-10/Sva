import type { TranscriptRevision } from "@sva/contracts";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { MemoryDraftStore } from "../lib/consultation/memoryStore";
import type { DraftStore, StoredRevision } from "../lib/consultation/model";
import { editSegment, newSegment } from "../lib/consultation/segments";
import { ConsultationRepository } from "../lib/db/consultations";
import { openDb } from "../lib/db/idb";
import { ApplyRejected, PlanRepository } from "../lib/db/plans";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { addDays, fmtDate, fmtDateLong, localDateIn } from "../lib/plan/dates";
import { buildFollowUp, emptyFuForm, followUpBlockers, FU_FIELDS, type FuField, type FuForm, resolvedDate } from "../lib/plan/followup";
import { candidateRecord, evidenceFromSelection, type Verification } from "../lib/plan/medication";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const DOCTOR = "Return for a follow-up in two weeks at the district hospital.";
const ALL: Verification = { method: "clinician_confirmed", verifiedAt: "2026-11-30T10:00:00Z", attestedFields: [...FU_FIELDS] };

describe("calendar dates", () => {
  it("uses the profile time zone for the consultation day", () => {
    // 20:00 UTC on 30 Nov is already 1 Dec in Kolkata (UTC+5:30), still 30 Nov in New York.
    expect(localDateIn("2026-11-30T20:00:00Z", "Asia/Kolkata")).toBe("2026-12-01");
    expect(localDateIn("2026-11-30T18:29:59Z", "Asia/Kolkata")).toBe("2026-11-30");
    expect(localDateIn("2026-11-30T18:30:00Z", "Asia/Kolkata")).toBe("2026-12-01");
    expect(localDateIn("2026-11-30T20:00:00Z", "America/New_York")).toBe("2026-11-30");
  });

  it("adds calendar days across month, year and leap boundaries", () => {
    expect(addDays("2026-11-30", 14)).toBe("2026-12-14");
    expect(addDays("2026-12-25", 14)).toBe("2027-01-08");
    expect(addDays("2028-02-22", 7)).toBe("2028-02-29");
    expect(addDays("2027-02-22", 7)).toBe("2027-03-01");
  });

  it("renders date-only values unambiguously and without a time", () => {
    expect(fmtDate("2026-12-14")).toBe("14 Dec 2026");
    expect(fmtDateLong("2026-12-14")).toBe("Monday, 14 Dec 2026");
    expect(fmtDate("2026-12-14")).not.toMatch(/\d{1,2}:\d{2}|\//);
  });

  it("resolves relative and exact form dates", () => {
    const f = emptyFuForm("2026-11-30");
    expect(resolvedDate({ ...f, amount: "2" })).toBe("2026-12-14");
    expect(resolvedDate({ ...f, amount: "10", unit: "days" })).toBe("2026-12-10");
    expect(resolvedDate({ ...f, amount: "0" })).toBeNull();
    expect(resolvedDate({ ...f, amount: "two" })).toBeNull();
    expect(resolvedDate({ ...f, mode: "exact", exactDate: "2026-02-30" })).toBeNull();
    expect(resolvedDate({ ...f, mode: "exact", exactDate: "2026-12-20" })).toBe("2026-12-20");
  });
});

async function world(retain: boolean, createdAt = "2026-11-30T05:00:00Z") {
  const f = new IDBFactory();
  const db = await openDb(f);
  await new ProfileRepository(db).seedDemo();
  await new ProfileRepository(db).setActive(MEERA);
  const clock = () => new Date(createdAt);
  const store: DraftStore = retain ? new ConsultationRepository(db, clock) : new MemoryDraftStore(clock);
  const { draft, revision } = await store.create({
    profileId: MEERA,
    source: "manual",
    fixtureId: null,
    locale: "en-IN",
    segments: [newSegment(DOCTOR), newSegment("Okay.")],
  });
  const r2 = await store.addRevision(MEERA, draft.id, 1, [editSegment(revision.segments[0], DOCTOR, "doctor"), revision.segments[1]]);
  const { savedAt: _s, ...t } = r2 as StoredRevision;
  void _s;
  return { f, db, store, draft, t: t as TranscriptRevision, plans: new PlanRepository(db) };
}

const QUOTES: Partial<Record<FuField, string>> = { date: "in two weeks", facility: "district hospital" };

function evidenceFor(t: TranscriptRevision, quotes = QUOTES) {
  const seg = t.segments[0];
  return Object.fromEntries(
    Object.entries(quotes).flatMap(([k, q]) => {
      if (!q) return [];
      const at = seg.text.indexOf(q);
      return [[k, evidenceFromSelection(seg.text, at, at + q.length, seg.id, t.revision)!]];
    }),
  );
}

const FORM: FuForm = { ...emptyFuForm("2026-11-30"), amount: "2", facility: "district hospital" };

function verified(t: TranscriptRevision, form = FORM, quotes = QUOTES, v = ALL) {
  const p = buildFollowUp("0d9b3c55-1f6e-4a8b-9c2d-7e1f3a5b6c70", form, evidenceFor(t, quotes));
  if (!p.success) throw p.error;
  return { p: p.data, record: candidateRecord(t, p.data, 1, v) };
}

const rel = (consultationDate = "2026-11-30", amount = 2) => ({ consultationDate, amount, unit: "weeks" as const });

describe("follow-up confirmation", () => {
  it("retained: stores a date-only reminder once; replay adds nothing; survives reload", async () => {
    const w = await world(true);
    const { p, record } = verified(w.t);
    expect(followUpBlockers(w.t, p, ALL)).toEqual([]);
    expect(p.time.status).toBe("missing");
    const input = { activeProfileId: MEERA, record, transcript: null, relative: rel(), consultationAt: null };
    const first = await w.plans.applyFollowUp(input);
    expect(first.created).toBe(true);
    expect(await w.plans.applyFollowUp(input)).toEqual({ followUp: first.followUp, created: false });
    w.db.close();
    const list = await new PlanRepository(await openDb(w.f)).listFollowUps(MEERA);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      localDate: "2026-12-14",
      localTime: null,
      facility: "district hospital",
      status: "reminder",
      resolvedFrom: { consultationDate: "2026-11-30", amount: 2, unit: "weeks" },
      provenance: { transcriptRetained: true },
    });
    expect(list[0].provenance.quotes.map((q) => q.quote)).toEqual(["in two weeks", "district hospital"]);
  });

  it("session-only draft: uses the in-memory transcript and writes no transcript", async () => {
    const w = await world(false);
    const res = await w.plans.applyFollowUp({
      activeProfileId: MEERA,
      record: verified(w.t).record,
      transcript: w.t,
      relative: rel(),
      consultationAt: w.draft.createdAt,
    });
    expect(res.followUp.provenance.transcriptRetained).toBe(false);
    const count = (s: string) =>
      new Promise<number>((r) => (w.db.transaction(s).objectStore(s).count().onsuccess = (e) => r((e.target as IDBRequest<number>).result)));
    expect([await count("consultations"), await count("transcriptRevisions"), await count("followUps")]).toEqual([0, 0, 1]);
  });

  it("checks the consultation day in the profile time zone", async () => {
    // Created 20:00 UTC on 30 Nov = 1 Dec in Kolkata, so 1 Dec is a valid consultation date.
    const late = await world(true, "2026-11-30T20:00:00Z");
    const form = { ...FORM, consultationDate: "2026-12-01" };
    const { record } = verified(late.t, form);
    const r = await late.plans.applyFollowUp({ activeProfileId: MEERA, record, transcript: null, relative: rel("2026-12-01"), consultationAt: null });
    expect(r.followUp.localDate).toBe("2026-12-15");

    // Created 05:00 UTC on 30 Nov: claiming the consultation was on 1 Dec is rejected.
    const early = await world(true);
    const e = verified(early.t, form);
    await expect(
      early.plans.applyFollowUp({ activeProfileId: MEERA, record: e.record, transcript: null, relative: rel("2026-12-01"), consultationAt: null }),
    ).rejects.toBeInstanceOf(ApplyRejected);
  });

  const reject = async (w: Awaited<ReturnType<typeof world>>, record: unknown, relative: ReturnType<typeof rel> | null = rel(), active = MEERA) => {
    await expect(
      w.plans.applyFollowUp({ activeProfileId: active, record: record as never, transcript: null, relative, consultationAt: null }),
    ).rejects.toBeInstanceOf(ApplyRejected);
    expect(await w.plans.listFollowUps(MEERA)).toEqual([]);
  };

  it("rejects a date that does not match the stated interval", async () => {
    const w = await world(true);
    const { record } = verified(w.t);
    await reject(w, record, rel("2026-11-29"));
    await reject(w, record, { ...rel(), amount: 3 });
  });

  it("rejects missing date, blanket confirmation, wrong profile and unlabeled evidence", async () => {
    const w = await world(true);
    const noDate = verified(w.t, { ...FORM, amount: "" }, { facility: "district hospital" });
    expect(followUpBlockers(w.t, noDate.p, ALL)).toEqual(["The follow-up date is required."]);
    await reject(w, noDate.record, null);

    const partial = { ...ALL, attestedFields: ["date"] };
    const blanket = verified(w.t, FORM, QUOTES, partial);
    expect(followUpBlockers(w.t, blanket.p, partial)).toEqual(["Check every field, including the ones marked Not specified."]);
    await reject(w, blanket.record);

    const { record, p } = verified(w.t);
    await reject(w, record, rel(), ARJUN);
    await reject(w, { ...record, profileId: ARJUN }, rel(), ARJUN);

    const unlabeled = { ...w.t, segments: [{ ...w.t.segments[0], speaker: "unknown" as const, attributionSource: "none" as const }, w.t.segments[1]] };
    expect(followUpBlockers(unlabeled, p, ALL)[0]).toMatch(/Label the paragraphs/);
  });

  it("a medication record cannot be applied as a follow-up", async () => {
    const w = await world(true);
    const { record } = verified(w.t);
    await reject(w, { ...record, proposal: { ...record.proposal, kind: "medication" } });
  });
});
