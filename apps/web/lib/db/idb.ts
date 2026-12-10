// Minimal promise wrapper over native IndexedDB. Local records are canonical
// (SPEC ADR-005); there is no server copy. Bump DB_VERSION and extend
// `upgrade` for new stores; never drop user data in an upgrade.
import { z } from "zod";

export const DB_NAME = "sva";
// v8 pre-creates every remaining 1.0 store, so no later milestone bumps this again.
export const DB_VERSION = 8;

export type StoreName =
  | "profiles"
  | "meta"
  | "consultations"
  | "transcriptRevisions"
  | "consents"
  | "candidates"
  | "medicationPlans"
  | "followUps"
  | "measurementTasks"
  | "doseReports"
  | "reminderPrefs"
  | "snoozes"
  | "observations"
  | "symptoms"
  | "inbox"
  | "sharing"
  | "documents"
  | "documentBlobs"
  | "bills"
  | "refills"
  | "civicCards"
  | "emergencyCard";

// Pre-created in v8 for later 1.0 features. Keyed by "id" unless one record per profile.
export const PRECREATED_STORES = ["inbox", "sharing", "documents", "documentBlobs", "bills", "refills", "civicCards", "emergencyCard"] as const satisfies readonly StoreName[];

function upgrade(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains("profiles")) db.createObjectStore("profiles", { keyPath: "id" });
  if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
  // v2 (#10): consultation drafts, append-only transcript revisions, retention consents.
  if (!db.objectStoreNames.contains("consultations"))
    db.createObjectStore("consultations", { keyPath: "id" }).createIndex("profileId", "profileId");
  if (!db.objectStoreNames.contains("transcriptRevisions"))
    db.createObjectStore("transcriptRevisions", { keyPath: ["consultationId", "revision"] }).createIndex(
      "consultationId",
      "consultationId",
    );
  if (!db.objectStoreNames.contains("consents"))
    db.createObjectStore("consents", { keyPath: "id" }).createIndex("consultationId", "consultationId");
  // v3 (#12): reviewed candidates and verified medication plans.
  if (!db.objectStoreNames.contains("candidates"))
    db.createObjectStore("candidates", { keyPath: "proposal.id" }).createIndex("profileId", "profileId");
  if (!db.objectStoreNames.contains("medicationPlans"))
    db.createObjectStore("medicationPlans", { keyPath: "id" }).createIndex("profileId", "profileId");
  if (!db.objectStoreNames.contains("followUps"))
    db.createObjectStore("followUps", { keyPath: "id" }).createIndex("profileId", "profileId");
  if (!db.objectStoreNames.contains("measurementTasks"))
    db.createObjectStore("measurementTasks", { keyPath: "id" }).createIndex("profileId", "profileId");
  if (!db.objectStoreNames.contains("doseReports"))
    db.createObjectStore("doseReports", { keyPath: "id" }).createIndex("profileId", "profileId");
  if (!db.objectStoreNames.contains("reminderPrefs"))
    db.createObjectStore("reminderPrefs", { keyPath: "key" }).createIndex("profileId", "profileId");
  // v7: snoozes (#23, key = dose occurrence id), observations (#24), symptoms (#25).
  if (!db.objectStoreNames.contains("snoozes"))
    db.createObjectStore("snoozes", { keyPath: "id" }).createIndex("profileId", "profileId");
  if (!db.objectStoreNames.contains("observations"))
    db.createObjectStore("observations", { keyPath: "id" }).createIndex("profileId", "profileId");
  if (!db.objectStoreNames.contains("symptoms"))
    db.createObjectStore("symptoms", { keyPath: "id" }).createIndex("profileId", "profileId");
  // v8: empty stores for later 1.0 features; nothing existing is touched.
  for (const name of PRECREATED_STORES)
    if (!db.objectStoreNames.contains(name))
      db.createObjectStore(name, { keyPath: STORE_REGISTRY[name].keyPath }).createIndex("profileId", "profileId");
}

export function openDb(factory: IDBFactory = indexedDB, name: string = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = factory.open(name, DB_VERSION);
    r.onupgradeneeded = () => upgrade(r.result);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error("IndexedDB open failed"));
    r.onblocked = () => reject(new Error("IndexedDB upgrade blocked by another tab"));
  });
}

export function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error("IndexedDB request failed"));
  });
}

// Runs `fn` inside one transaction and resolves only after it commits, so a
// caller never reports success for a write that was rolled back.
export function transact<T>(
  db: IDBDatabase,
  stores: StoreName[],
  mode: IDBTransactionMode,
  fn: (t: IDBTransaction) => Promise<T>,
): Promise<T> {
  const t = db.transaction(stores, mode);
  const committed = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onabort = () => reject(t.error ?? new Error("IndexedDB transaction aborted"));
    t.onerror = () => reject(t.error ?? new Error("IndexedDB transaction failed"));
  });
  const result = fn(t).catch((e: unknown) => {
    try {
      t.abort();
    } catch {
      // already finished
    }
    throw e;
  });
  return Promise.all([result, committed]).then(([v]) => v);
}

// Sync mode decides what a future encrypted change-log may carry (ADR 0004):
// local_only never leaves the device, sync_eligible may sync once encrypted
// sync exists, server_mirrored is a local copy of something the server also holds.
export type SyncMode = "local_only" | "sync_eligible" | "server_mirrored";
export type StoreInfo = { keyPath: string | string[]; index: string | null; syncMode: SyncMode; profileScoped: boolean };

export const STORE_REGISTRY: Record<StoreName, StoreInfo> = {
  profiles: { keyPath: "id", index: null, syncMode: "sync_eligible", profileScoped: true },
  meta: { keyPath: "key", index: null, syncMode: "local_only", profileScoped: false },
  consultations: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  transcriptRevisions: { keyPath: ["consultationId", "revision"], index: "consultationId", syncMode: "sync_eligible", profileScoped: true },
  consents: { keyPath: "id", index: "consultationId", syncMode: "sync_eligible", profileScoped: true },
  candidates: { keyPath: "proposal.id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  medicationPlans: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  followUps: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  measurementTasks: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  doseReports: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  reminderPrefs: { keyPath: "key", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  snoozes: { keyPath: "id", index: "profileId", syncMode: "local_only", profileScoped: true },
  observations: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  symptoms: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  inbox: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  sharing: { keyPath: "profileId", index: "profileId", syncMode: "server_mirrored", profileScoped: true },
  documents: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  documentBlobs: { keyPath: "id", index: "profileId", syncMode: "local_only", profileScoped: true },
  bills: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  refills: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  civicCards: { keyPath: "id", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
  emergencyCard: { keyPath: "profileId", index: "profileId", syncMode: "sync_eligible", profileScoped: true },
};

export const SYNC_MODE = Object.fromEntries(
  Object.entries(STORE_REGISTRY).map(([k, v]) => [k, v.syncMode]),
) as Record<StoreName, SyncMode>;

// RFC 9562 UUIDv7: 48-bit ms timestamp, version 7, 12-bit counter, variant 10,
// 62 random bits. The counter keeps ids strictly ascending within one ms; when it
// overflows (or the clock steps back) the timestamp is carried forward instead.
let lastMs = -1;
let seq = 0;
export function newId(now: number = Date.now()): string {
  const r = new Uint8Array(10);
  crypto.getRandomValues(r);
  let ms = Math.max(Math.floor(now), lastMs);
  if (ms === lastMs) {
    seq++;
    if (seq > 0xfff) {
      ms++;
      seq = 0;
    }
  } else {
    seq = ((r[0] << 8) | r[1]) & 0x3ff;
  }
  lastMs = ms;
  const b = new Uint8Array(16);
  for (let i = 5; i >= 0; i--) {
    b[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  b[6] = 0x70 | (seq >> 8);
  b[7] = seq & 0xff;
  b[8] = 0x80 | (r[2] & 0x3f);
  b.set(r.subarray(3), 9);
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const DEVICE_ID_KEY = "deviceId";

// Inside a readwrite transaction that includes "meta": this device's id, created on first use.
export async function getDeviceId(t: IDBTransaction): Promise<string> {
  const store = t.objectStore("meta");
  const m = (await request(store.get(DEVICE_ID_KEY))) as { value?: unknown } | undefined;
  if (typeof m?.value === "string") return m.value;
  const value = crypto.randomUUID();
  await request(store.put({ key: DEVICE_ID_KEY, value }));
  return value;
}

// Optional on read so rows written before v8 still parse unchanged.
export const StampFields = {
  createdAt: z.iso.datetime().optional(),
  updatedAt: z.iso.datetime().optional(),
  rev: z.number().int().min(1).optional(),
  deviceId: z.string().uuid().optional(),
  v: z.number().int().min(1).optional(),
  deletedAt: z.iso.datetime().nullable().optional(),
};
export type StampRecord = { createdAt: string; updatedAt: string; rev: number; deviceId: string; v?: number; deletedAt?: string | null };

// Fields for a new (prev null) or updated row. createdAt is kept, rev counts up
// (a pre-v8 row without rev counts as revision 1), deviceId is the writer's.
export function stamp(prev: Partial<StampRecord> | null, opts: { now: Date; deviceId: string; v?: number }): StampRecord {
  const ts = opts.now.toISOString();
  const out: StampRecord = {
    createdAt: prev?.createdAt ?? ts,
    updatedAt: ts,
    rev: prev ? (prev.rev ?? 1) + 1 : 1,
    deviceId: opts.deviceId,
  };
  const v = opts.v ?? prev?.v;
  if (v !== undefined) out.v = v;
  if (prev?.deletedAt !== undefined) out.deletedAt = prev.deletedAt;
  return out;
}
