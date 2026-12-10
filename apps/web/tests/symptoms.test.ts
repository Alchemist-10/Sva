import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { openDb } from "../lib/db/idb";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { SymptomRejected, SymptomRepository } from "../lib/db/symptoms";
import { draftSymptom, type OnsetInput, type SymptomDraft } from "../lib/plan/symptom";
import { isUrgent } from "../lib/plan/urgent";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const KOL = "Asia/Kolkata";
// Frozen clock: 00:30 on 30 Nov 2026 in Kolkata, still 19:00 on 29 Nov in UTC.
const NOW = new Date("2026-11-29T19:00:00Z");
const ID = "0b6f2c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f";
const ID2 = "0b6f2c1e-1a2b-4c3d-8e9f-0a1b2c3d4e60";

const draft = (text: string, onset: OnsetInput | null, timeZone = KOL) => draftSymptom({ text, onset, now: NOW, timeZone });
const ok = (text: string, onset: OnsetInput, timeZone = KOL): SymptomDraft => {
  const r = draft(text, onset, timeZone);
  if (r.kind !== "draft") throw new Error(`expected a draft, got ${JSON.stringify(r)}`);
  return r.draft;
};

async function setup(f = new IDBFactory()) {
  const db = await openDb(f);
  const profiles = new ProfileRepository(db, () => NOW);
  await profiles.seedDemo();
  await profiles.setActive(MEERA);
  return { f, db, profiles, repo: new SymptomRepository(db) };
}

const rows = (db: IDBDatabase) =>
  new Promise<unknown[]>((r) => (db.transaction("symptoms").objectStore("symptoms").getAll().onsuccess = (e) => r((e.target as IDBRequest<unknown[]>).result)));

describe("drafting a symptom", () => {
  it("keeps the user's exact wording, trimmed only", () => {
    const d = ok("  Enikku innale muthal thalavedana undu.  ", { kind: "yesterday" });
    expect(d.description).toBe("Enikku innale muthal thalavedana undu.");
    expect(d.onset).toEqual({ raw: "Yesterday", localDate: "2026-11-29" });
  });

  it("asks for a description when it is empty or too long", () => {
    expect(draft("   ", { kind: "today" })).toEqual({ kind: "clarify", questions: [expect.stringMatching(/What symptom/)] });
    expect(draft("a".repeat(501), { kind: "today" })).toMatchObject({ kind: "clarify", questions: [expect.stringMatching(/500 characters/)] });
    expect(ok("a".repeat(500), { kind: "today" }).description).toHaveLength(500);
  });

  it("asks instead of guessing for a missing, unsupported or future onset", () => {
    expect(draft("Headache", null)).toMatchObject({ kind: "clarify", questions: [expect.stringMatching(/When did it start/)] });
    expect(draft("Headache", { kind: "last_week" } as unknown as OnsetInput)).toMatchObject({ kind: "clarify" });
    for (const value of ["0", "31", "45", "abc", "2.5", ""])
      expect(draft("Headache", { kind: "days_ago", value })).toMatchObject({ kind: "clarify", questions: [expect.stringMatching(/How many days/)] });
    expect(draft("Headache", { kind: "date", value: "2026-12-01" })).toMatchObject({ kind: "clarify", questions: [expect.stringMatching(/future/)] });
    expect(draft("Headache", { kind: "date", value: "2026-02-30" })).toMatchObject({ kind: "clarify", questions: [expect.stringMatching(/Which date/)] });
  });

  it("resolves relative onset in the profile time zone across midnight", () => {
    expect(ok("Headache", { kind: "today" }, KOL).onset).toEqual({ raw: "Today", localDate: "2026-11-30" });
    expect(ok("Headache", { kind: "today" }, "UTC").onset).toEqual({ raw: "Today", localDate: "2026-11-29" });
    expect(ok("Headache", { kind: "yesterday" }, "UTC").onset.localDate).toBe("2026-11-28");
    expect(ok("Headache", { kind: "days_ago", value: "3" }, KOL).onset).toEqual({ raw: "3 days ago", localDate: "2026-11-27" });
    expect(ok("Headache", { kind: "days_ago", value: "1" }, "UTC").onset).toEqual({ raw: "1 day ago", localDate: "2026-11-28" });
    // 30 Nov is today in Kolkata but still the future in UTC.
    expect(ok("Headache", { kind: "date", value: "2026-11-30" }, KOL).onset).toEqual({ raw: "2026-11-30", localDate: "2026-11-30" });
    expect(draft("Headache", { kind: "date", value: "2026-11-30" }, "UTC")).toMatchObject({ kind: "clarify" });
    expect(ok("Headache", { kind: "not_sure" }).onset).toEqual({ raw: "Not sure", localDate: null });
  });
});

describe("urgent statements", () => {
  const urgent = [
    "I have severe chest pain.",
    "My father CAN’T BREATHE",
    "She fainted in the kitchen",
    "എനിക്ക് നെഞ്ചുവേദനയുണ്ട്",
    "അമ്മയ്ക്ക് ശ്വാസം കിട്ടുന്നില്ല",
    "രക്തസ്രാവം നില്‍ക്കുന്നില്ല",
    "मुझे सीने में दर्द हो रहा है",
    "पापा बेहोश हो गए",
    "एक तरफ़ कमज़ोरी है",
  ];
  const harmless = [
    "Mild knee pain after moving the chest of drawers",
    "I can breathe fine but my nose is blocked",
    "I stroked the cat and my hand itches",
    "Enikku innale muthal thalavedana undu.",
    "मेरे सिर में दर्द है",
    "തലവേദനയുണ്ട്",
  ];

  it("detects listed phrases in English, Malayalam and Hindi, and the draft stops", () => {
    for (const t of urgent) {
      expect(isUrgent(t), t).toBe(true);
      expect(draft(t, { kind: "today" })).toEqual({ kind: "urgent" });
    }
  });

  it("does not flag sentences that only share a harmless word", () => {
    for (const t of harmless) expect(isUrgent(t), t).toBe(false);
  });

  it("urgent text is checked before anything else, even without an onset", () => {
    expect(draft("chest pain", null)).toEqual({ kind: "urgent" });
  });

  it("the repository rejects urgent text and stores nothing", async () => {
    const { db, repo } = await setup();
    for (const [i, t] of urgent.entries()) {
      const forged: SymptomDraft = { description: t, onset: { raw: "Today", localDate: "2026-11-30" } };
      const id = `0b6f2c1e-1a2b-4c3d-8e9f-0a1b2c3d4e${String(i).padStart(2, "0")}`;
      await expect(repo.record({ activeProfileId: MEERA, draft: forged, id, now: NOW })).rejects.toMatchObject({ reason: "urgent" });
    }
    expect(await rows(db)).toEqual([]);
  });
});

describe("recording a symptom", () => {
  const d = ok("Enikku innale muthal thalavedana undu.", { kind: "yesterday" });

  it("saves the exact wording and onset for the active profile", async () => {
    const { repo } = await setup();
    const r = await repo.record({ activeProfileId: MEERA, draft: d, id: ID, now: NOW });
    expect(r.created).toBe(true);
    expect(r.symptom).toMatchObject({
      createdAt: NOW.toISOString(),
      rev: 1,
      id: ID,
      profileId: MEERA,
      description: "Enikku innale muthal thalavedana undu.",
      onset: { raw: "Yesterday", localDate: "2026-11-29" },
      recordedAt: NOW.toISOString(),
      source: "self_reported",
    });
  });

  it("cancellation writes nothing: drafting alone never touches storage", async () => {
    const { db } = await setup();
    draft("Headache", { kind: "today" });
    expect(await rows(db)).toEqual([]);
  });

  it("replaying the same id writes nothing and returns the stored record unchanged", async () => {
    const { db, repo } = await setup();
    const first = await repo.record({ activeProfileId: MEERA, draft: d, id: ID, now: NOW });
    const other = ok("Something else", { kind: "today" });
    const again = await repo.record({ activeProfileId: MEERA, draft: other, id: ID, now: new Date("2026-11-29T20:00:00Z") });
    expect(again).toEqual({ symptom: first.symptom, created: false });
    expect(await rows(db)).toHaveLength(1);
  });

  it("a reload keeps the record and lists newest first", async () => {
    const { f, repo } = await setup();
    await repo.record({ activeProfileId: MEERA, draft: d, id: ID, now: NOW });
    await repo.record({ activeProfileId: MEERA, draft: ok("Cough", { kind: "today" }), id: ID2, now: new Date("2026-11-29T19:05:00Z") });
    const reopened = new SymptomRepository(await openDb(f));
    expect((await reopened.list(MEERA)).map((s) => s.description)).toEqual(["Cough", "Enikku innale muthal thalavedana undu."]);
  });

  it("rejects a profile that is not the active one, or does not exist", async () => {
    const { db, repo } = await setup();
    await expect(repo.record({ activeProfileId: ARJUN, draft: d, id: ID, now: NOW })).rejects.toBeInstanceOf(SymptomRejected);
    await expect(repo.record({ activeProfileId: "0b6f2c1e-1a2b-4c3d-8e9f-0a1b2c3d4eff", draft: d, id: ID, now: NOW })).rejects.toMatchObject({ reason: "profile" });
    expect(await rows(db)).toEqual([]);
  });

  it("another profile sees none of them, and cannot replay its id", async () => {
    const { repo, profiles } = await setup();
    await repo.record({ activeProfileId: MEERA, draft: d, id: ID, now: NOW });
    expect(await repo.list(ARJUN)).toEqual([]);
    await profiles.setActive(ARJUN);
    await expect(repo.record({ activeProfileId: ARJUN, draft: d, id: ID, now: NOW })).rejects.toMatchObject({ reason: "profile" });
    expect(await repo.list(MEERA)).toHaveLength(1);
  });

  it("rejects a forged future onset or empty wording", async () => {
    const { db, repo } = await setup();
    const future: SymptomDraft = { description: "Headache", onset: { raw: "2026-12-01", localDate: "2026-12-01" } };
    await expect(repo.record({ activeProfileId: MEERA, draft: future, id: ID, now: NOW })).rejects.toMatchObject({ reason: "invalid" });
    const empty: SymptomDraft = { description: "  ", onset: { raw: "Not sure", localDate: null } };
    await expect(repo.record({ activeProfileId: MEERA, draft: empty, id: ID2, now: NOW })).rejects.toMatchObject({ reason: "invalid" });
    expect(await rows(db)).toEqual([]);
  });
});
