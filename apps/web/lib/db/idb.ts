// Minimal promise wrapper over native IndexedDB. Local records are canonical
// (SPEC ADR-005); there is no server copy. Bump DB_VERSION and extend
// `upgrade` for new stores; never drop user data in an upgrade.
export const DB_NAME = "sva";
export const DB_VERSION = 7;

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
  | "symptoms";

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
