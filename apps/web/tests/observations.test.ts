import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { openDb, request, transact } from "../lib/db/idb";
import { ObservationRejected, ObservationRepository } from "../lib/db/observations";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { draftObservation, type ObservationDraft, type ObservationInput, OTHER } from "../lib/plan/observation";

const [MEERA, ARJUN] = DEMO_PROFILES.map((p) => p.id);
const NOW = new Date("2026-11-30T06:00:00Z"); // 11:30 in Asia/Kolkata
const BASE: ObservationInput = {
  metric: "fasting blood glucose",
  taskId: null,
  valueRaw: "130",
  unit: "mg/dL",
  unitOther: "",
  date: "2026-11-30",
  time: "07:15",
  context: "fasting",
  timeZone: "Asia/Kolkata",
};
const ID = "0b6f1d2e-3c4a-4b5c-8d6e-7f8091a2b3c4";

const draft = (p: Partial<ObservationInput> = {}): ObservationDraft => {
  const r = draftObservation({ ...BASE, ...p }, NOW);
  if (!r.ok) throw new Error(r.issues.join("; "));
  return r.draft;
};
const issues = (p: Partial<ObservationInput>) => {
  const r = draftObservation({ ...BASE, ...p }, NOW);
  return r.ok ? [] : r.issues;
};

async function world(active = MEERA) {
  const f = new IDBFactory();
  const db = await openDb(f);
  const profiles = new ProfileRepository(db);
  await profiles.seedDemo();
  await profiles.setActive(active);
  return { f, db, repo: new ObservationRepository(db) };
}

async function addTask(db: IDBDatabase, id: string, profileId: string) {
  const task = {
    id,
    profileId,
    candidateId: "3c8e1a2b-5d4f-4e6a-8b9c-0d1e2f3a4b5c",
    candidateVersion: 1,
    consultationId: "4d9f2b3c-6e5a-4f7b-9cad-1e2f3a4b5c6d",
    transcriptRevision: 2,
    metric: "fasting blood glucose",
    frequency: "daily",
    timing: "every morning",
    status: "active",
    verification: { method: "prescription_checked", verifiedAt: "2026-11-29T10:00:00Z", attestedFields: ["metric", "frequency", "timing"] },
    provenance: { transcriptRetained: false, quotes: [] },
    createdAt: "2026-11-29T10:00:00.000Z",
  };
  await transact(db, ["measurementTasks"], "readwrite", (t) => request(t.objectStore("measurementTasks").add(task)));
}

describe("draftObservation", () => {
  it("asks for a missing, empty or unknown unit and never guesses one", () => {
    expect(issues({ unit: "" })[0]).toMatch(/Which unit/);
    expect(issues({ unit: OTHER, unitOther: "  " })[0]).toMatch(/Type the unit/);
    expect(issues({ unit: "mg" })[0]).toMatch(/Choose a unit/);
  });

  it("asks when the value carries its own unit text instead of picking one", () => {
    expect(issues({ valueRaw: "130 mg" })[0]).toMatch(/includes "mg"/);
    expect(issues({ valueRaw: "130mg/dL" })[0]).toMatch(/includes "mg\/dL"/);
    expect(issues({ valueRaw: "5,6", unit: "mmol/L" })[0]).toMatch(/decimal/);
  });

  it("rejects values that are not one finite number", () => {
    for (const v of ["", "  ", "abc", "NaN", "Infinity", "-Infinity", "1e999", "9".repeat(400), "1.2.3", "130?"]) expect(issues({ valueRaw: v }), v).not.toEqual([]);
  });

  it("asks for a missing or impossible time and rejects the future", () => {
    expect(issues({ date: "" })[0]).toMatch(/When was it measured/);
    expect(issues({ time: "" })[0]).toMatch(/When was it measured/);
    expect(issues({ date: "2026-02-30" })[0]).toMatch(/does not exist/);
    expect(issues({ time: "11:31" })[0]).toMatch(/future/);
    expect(issues({ time: "11:30" })).toEqual([]);
  });

  it("keeps raw wording and unit exactly; no substitution or interpretation", () => {
    const d = draft({ valueRaw: "130.0", unit: OTHER, unitOther: "mg/dl" });
    expect(d).toEqual({
      metric: "fasting blood glucose",
      taskId: null,
      valueRaw: "130.0",
      value: 130,
      values: null,
      unit: "mg/dl",
      measuredAt: "2026-11-30T01:45:00.000Z",
      measuredLocalDate: "2026-11-30",
      context: "fasting",
    });
    expect(draft({ valueRaw: "5.6", unit: "mmol/L" })).toMatchObject({ valueRaw: "5.6", value: 5.6, unit: "mmol/L" });
  });

  it("accepts 120/80 only with mmHg and keeps both numbers and the raw text", () => {
    expect(draft({ metric: "blood pressure", valueRaw: "120/80", unit: "mmHg", context: "" })).toMatchObject({
      valueRaw: "120/80",
      value: null,
      values: [120, 80],
      unit: "mmHg",
      context: null,
    });
    expect(issues({ valueRaw: "120/80", unit: "mg/dL" })[0]).toMatch(/only accepted with mmHg/);
  });
});

describe("ObservationRepository", () => {
  it("records once; replay writes nothing; reload keeps it; another profile sees none", async () => {
    const w = await world();
    const d = draft({ unit: OTHER, unitOther: "mg/dl" });
    const first = await w.repo.record({ activeProfileId: MEERA, draft: d, id: ID, now: NOW });
    expect(first.created).toBe(true);
    expect(first.observation).toMatchObject({ profileId: MEERA, valueRaw: "130", value: 130, unit: "mg/dl", source: "self_reported", recordedAt: NOW.toISOString() });
    const again = await w.repo.record({ activeProfileId: MEERA, draft: draft({ valueRaw: "140" }), id: ID, now: new Date(NOW.getTime() + 60_000) });
    expect(again).toEqual({ observation: first.observation, created: false });
    w.db.close();
    const reopened = new ObservationRepository(await openDb(w.f));
    expect(await reopened.list(MEERA)).toEqual([first.observation]);
    expect(await reopened.list(ARJUN)).toEqual([]);
  });

  it("rejects a confirmation for a profile that is not active", async () => {
    const w = await world(ARJUN);
    await expect(w.repo.record({ activeProfileId: MEERA, draft: draft(), id: ID, now: NOW })).rejects.toBeInstanceOf(ObservationRejected);
    expect(await w.repo.list(MEERA)).toEqual([]);
  });

  it("accepts the profile's own task and rejects another profile's task", async () => {
    const w = await world();
    await addTask(w.db, "mine:v1", MEERA);
    await addTask(w.db, "theirs:v1", ARJUN);
    await expect(w.repo.record({ activeProfileId: MEERA, draft: draft({ taskId: "theirs:v1" }), id: ID, now: NOW })).rejects.toThrow(/another profile/);
    await expect(w.repo.record({ activeProfileId: MEERA, draft: draft({ taskId: "missing:v1" }), id: ID, now: NOW })).rejects.toThrow(/another profile/);
    await expect(
      w.repo.record({ activeProfileId: MEERA, draft: draft({ taskId: "mine:v1", metric: "weight" }), id: ID, now: NOW }),
    ).rejects.toThrow(/does not match/);
    const ok = await w.repo.record({ activeProfileId: MEERA, draft: draft({ taskId: "mine:v1" }), id: ID, now: NOW });
    expect(ok.observation.taskId).toBe("mine:v1");
  });

  it("rejects a future time and a tampered draft", async () => {
    const w = await world();
    const d = draft();
    await expect(w.repo.record({ activeProfileId: MEERA, draft: d, id: ID, now: new Date("2026-11-30T01:00:00Z") })).rejects.toThrow(/future/);
    await expect(w.repo.record({ activeProfileId: MEERA, draft: { ...d, value: 7.2 }, id: ID, now: NOW })).rejects.toThrow(/changed/);
    await expect(w.repo.record({ activeProfileId: MEERA, draft: { ...d, unit: "" }, id: ID, now: NOW })).rejects.toBeInstanceOf(ObservationRejected);
    await expect(w.repo.record({ activeProfileId: MEERA, draft: { ...d, valueRaw: "Infinity", value: Infinity }, id: ID, now: NOW })).rejects.toBeInstanceOf(
      ObservationRejected,
    );
    expect(await w.repo.list(MEERA)).toEqual([]);
  });

  it("lists newest first", async () => {
    const w = await world();
    await w.repo.record({ activeProfileId: MEERA, draft: draft({ time: "07:00" }), id: ID, now: NOW });
    const later = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
    await w.repo.record({ activeProfileId: MEERA, draft: draft({ time: "09:00", valueRaw: "142" }), id: later, now: NOW });
    expect((await w.repo.list(MEERA)).map((o) => o.valueRaw)).toEqual(["142", "130"]);
  });
});
