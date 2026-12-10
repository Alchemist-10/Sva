import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { ConsultationDraft, RetentionConsent, StoredRevision } from "../lib/consultation/model";
import { StoredReport } from "../lib/db/doses";
import { DB_VERSION, DEVICE_ID_KEY, getDeviceId, newId, openDb, PRECREATED_STORES, request, STORE_REGISTRY, stamp, type StoreName, SYNC_MODE, transact } from "../lib/db/idb";
import { Observation } from "../lib/db/observations";
import { FollowUp, MeasurementTask, MedicationPlan } from "../lib/db/plans";
import { Profile, ProfileRepository } from "../lib/db/profiles";
import { StoredSnooze } from "../lib/db/snoozes";
import { StoredSymptom } from "../lib/db/symptoms";

const V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("newId (UUIDv7)", () => {
  it("has version 7, variant 10 and the lowercase 36-char form", () => {
    for (let i = 0; i < 200; i++) expect(newId()).toMatch(V7);
  });

  it("encodes the millisecond timestamp in the first 48 bits", () => {
    const t = Date.UTC(2026, 11, 10, 9, 30);
    const id = newId(t + 10_000_000);
    expect(parseInt(id.replace(/-/g, "").slice(0, 12), 16)).toBe(t + 10_000_000);
  });

  it("stays unique and strictly ascending for 10000 ids in one frozen millisecond", () => {
    const t = Date.UTC(2027, 0, 1);
    const ids = Array.from({ length: 10_000 }, () => newId(t));
    expect(new Set(ids).size).toBe(ids.length);
    for (let i = 1; i < ids.length; i++) expect(ids[i] > ids[i - 1]).toBe(true);
  });

  it("sorts chronologically across milliseconds", () => {
    const t = Date.UTC(2028, 0, 1);
    const a = newId(t);
    const b = newId(t + 1);
    const c = newId(t + 5000);
    expect(a < b && b < c).toBe(true);
    // A clock that steps back never produces a smaller id.
    expect(newId(t) > c).toBe(true);
  });
});

describe("stamp", () => {
  const dev = "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9caa";
  const t0 = new Date("2026-12-01T05:00:00.000Z");
  const t1 = new Date("2026-12-02T05:00:00.000Z");

  it("creates rev 1 with createdAt = updatedAt", () => {
    expect(stamp(null, { now: t0, deviceId: dev })).toEqual({ createdAt: t0.toISOString(), updatedAt: t0.toISOString(), rev: 1, deviceId: dev });
  });

  it("keeps createdAt and counts rev up on update; a pre-v8 row counts as rev 1", () => {
    const first = stamp(null, { now: t0, deviceId: dev, v: 2 });
    expect(stamp(first, { now: t1, deviceId: dev })).toEqual({ createdAt: t0.toISOString(), updatedAt: t1.toISOString(), rev: 2, deviceId: dev, v: 2 });
    expect(stamp({ createdAt: t0.toISOString() }, { now: t1, deviceId: dev }).rev).toBe(2);
  });
});

describe("deviceId", () => {
  it("is created once in meta and reused", async () => {
    const db = await openDb(new IDBFactory());
    const a = await transact(db, ["meta"], "readwrite", (t) => getDeviceId(t));
    const b = await transact(db, ["meta"], "readwrite", (t) => getDeviceId(t));
    expect(a).toMatch(V4);
    expect(b).toBe(a);
    const row = await transact(db, ["meta"], "readonly", (t) => request(t.objectStore("meta").get(DEVICE_ID_KEY)));
    expect(row).toEqual({ key: DEVICE_ID_KEY, value: a });
  });

  it("is stamped on profile writes and rev counts up on update", async () => {
    const db = await openDb(new IDBFactory());
    const repo = new ProfileRepository(db, () => new Date("2026-12-01T05:00:00.000Z"));
    const p = await repo.create({ displayName: "Test", relation: "Self (fictional)", locale: "en-IN", timezone: "Asia/Kolkata" });
    expect(p.id).toMatch(V4);
    expect(p.rev).toBe(1);
    const next = await repo.setLocale(p.id, "hi-IN");
    expect(next.rev).toBe(2);
    expect(next.deviceId).toBe(p.deviceId);
  });
});

describe("store registry", () => {
  it("lists every object store with its keyPath and index", async () => {
    const db = await openDb(new IDBFactory());
    expect(DB_VERSION).toBe(8);
    const names = Array.from(db.objectStoreNames).sort();
    expect(names).toHaveLength(22);
    expect(Object.keys(STORE_REGISTRY).sort()).toEqual(names);
    const t = db.transaction(names, "readonly");
    for (const n of names as StoreName[]) {
      const s = t.objectStore(n);
      expect(s.keyPath, n).toEqual(STORE_REGISTRY[n].keyPath);
      const idx = STORE_REGISTRY[n].index;
      if (idx) expect(s.indexNames.contains(idx), n).toBe(true);
      expect(SYNC_MODE[n]).toBe(STORE_REGISTRY[n].syncMode);
    }
    for (const n of PRECREATED_STORES) expect(t.objectStore(n).indexNames.contains("profileId"), n).toBe(true);
    expect(t.objectStore("documentBlobs").keyPath).toBe("id");
    expect(t.objectStore("sharing").keyPath).toBe("profileId");
    expect(t.objectStore("emergencyCard").keyPath).toBe("profileId");
  });
});

// Store layout exactly as v7 shipped it.
function v7(db: IDBDatabase) {
  const ix = (name: string, key: string | string[], index: string) => db.createObjectStore(name, { keyPath: key }).createIndex(index, index);
  db.createObjectStore("profiles", { keyPath: "id" });
  db.createObjectStore("meta", { keyPath: "key" });
  ix("consultations", "id", "profileId");
  ix("transcriptRevisions", ["consultationId", "revision"], "consultationId");
  ix("consents", "id", "consultationId");
  ix("candidates", "proposal.id", "profileId");
  for (const s of ["medicationPlans", "followUps", "measurementTasks", "doseReports", "snoozes", "observations", "symptoms"]) ix(s, "id", "profileId");
  ix("reminderPrefs", "key", "profileId");
}

const P = "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c01";
const C = "11111111-1111-4111-8111-111111111111";
const CO = "22222222-2222-4222-8222-222222222222";
const CA = "33333333-3333-4333-8333-333333333333";
const SEG = "44444444-4444-4444-8444-444444444444";
const TS = "2026-11-30T05:00:00.000Z";
const ver = { method: "prescription_checked", verifiedAt: TS, attestedFields: ["name"] };
const prov = { transcriptRetained: true, quotes: [] };
const link = { profileId: P, candidateId: CA, candidateVersion: 1, consultationId: C, transcriptRevision: 1 };

const SEEDED: [StoreName, unknown, { safeParse: (v: unknown) => { success: boolean } } | null][] = [
  ["profiles", { id: P, displayName: "Meera", relation: "Mother (fictional)", locale: "ml-IN", timezone: "Asia/Kolkata", synthetic: true, createdAt: TS, updatedAt: TS, schemaVersion: 1 }, Profile],
  ["meta", { key: "activeProfileId", value: P }, null],
  ["consultations", { id: C, profileId: P, source: "manual", fixtureId: null, locale: "en-IN", retained: true, consentId: CO, status: "draft", createdAt: TS, updatedAt: TS, latestRevision: 1 }, ConsultationDraft],
  ["transcriptRevisions", { consultationId: C, profileId: P, revision: 1, source: "manual", locale: "en-IN", segments: [{ id: SEG, text: "Take one tablet daily.", startMs: null, endMs: null, speaker: "unknown", attributionSource: "none" }], savedAt: TS }, StoredRevision],
  ["consents", { id: CO, profileId: P, consultationId: C, scope: "retain", grantedAt: TS, revokedAt: null, policyVersion: "draft-retention-1" }, RetentionConsent],
  ["candidates", { proposal: { id: CA, kind: "note" }, profileId: P, consultationId: C }, null],
  ["medicationPlans", { id: `${CA}:v1`, ...link, nameRaw: "Fictionalol", strength: null, dose: { value: 1, unit: "tablet", raw: "one tablet" }, frequency: "daily", weekday: null, mealTiming: null, explicitTimes: ["08:00"], startDate: null, endDate: null, status: "active", verification: ver, provenance: prov, createdAt: TS }, MedicationPlan],
  ["followUps", { id: `${CA}:fu`, ...link, localDate: "2026-12-14", localTime: null, facility: null, status: "reminder", resolvedFrom: null, verification: ver, provenance: prov, createdAt: TS }, FollowUp],
  ["measurementTasks", { id: `${CA}:ms`, ...link, metric: "weight", frequency: "daily", timing: null, status: "active", verification: ver, provenance: prov, createdAt: TS }, MeasurementTask],
  ["doseReports", { id: `${CA}:v1:2026-11-30:08:00`, profileId: P, planId: `${CA}:v1`, date: "2026-11-30", slot: "08:00", status: "taken", loggedAt: TS, selfReported: true, source: "manual" }, StoredReport],
  ["reminderPrefs", { key: `${CA}:v1:after-breakfast`, profileId: P, planId: `${CA}:v1`, slot: "after-breakfast", time: "08:30" }, null],
  ["snoozes", { id: `${CA}:v1:2026-11-30:20:00`, profileId: P, planId: `${CA}:v1`, date: "2026-11-30", slot: "20:00", minutes: 15, until: "2026-11-30T14:45:00.000Z", createdAt: TS }, StoredSnooze],
  ["observations", { id: "55555555-5555-4555-8555-555555555555", profileId: P, metric: "weight", taskId: null, valueRaw: "60", value: 60, values: null, unit: "kg", measuredAt: TS, measuredLocalDate: "2026-11-30", context: null, source: "self_reported", recordedAt: TS }, Observation],
  ["symptoms", { id: "66666666-6666-4666-8666-666666666666", profileId: P, description: "Mild headache", onset: { raw: "today", localDate: "2026-11-30" }, recordedAt: TS, source: "self_reported" }, StoredSymptom],
];

describe("v7 to v8 migration", () => {
  it("keeps every row of every v7 store and each still parses without repair", async () => {
    const f = new IDBFactory();
    const old = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = f.open("sva", 7);
      r.onupgradeneeded = () => v7(r.result);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    expect(old.objectStoreNames.length).toBe(14);
    const stores = SEEDED.map(([s]) => s);
    expect(new Set(stores).size).toBe(14);
    await transact(old, stores, "readwrite", async (t) => {
      for (const [s, row] of SEEDED) await request(t.objectStore(s).add(row));
    });
    old.close();

    const db = await openDb(f);
    expect(db.version).toBe(8);
    expect(db.objectStoreNames.length).toBe(22);
    const rows = await transact(db, stores, "readonly", async (t) => {
      const out: Partial<Record<StoreName, unknown[]>> = {};
      for (const s of stores) out[s] = await request(t.objectStore(s).getAll());
      return out;
    });
    for (const [s, row, schema] of SEEDED) {
      expect(rows[s], s).toEqual([row]);
      if (schema) expect(schema.safeParse(row).success, s).toBe(true);
    }
  });
});
