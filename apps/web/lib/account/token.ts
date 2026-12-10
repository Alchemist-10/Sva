// The bearer token for the optional Sva server account. It lives in its own IndexedDB database so
// signing out or deleting the server account never reads or writes the health records in "sva".
// Without IndexedDB the token is kept in memory only, so the user signs in again after a reload.

const DB_NAME = "sva-auth";
const STORE = "session";
const KEY = "bearer";

let memory: string | null = null;

const factory = (): IDBFactory | null =>
  typeof indexedDB === "undefined" ? null : indexedDB;

function openAuthDb(f: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = f.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(
  f: IDBFactory,
  mode: IDBTransactionMode,
  op: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openAuthDb(f);
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = op(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function getToken(): Promise<string | null> {
  const f = factory();
  if (!f) return memory;
  try {
    const v = await withStore(f, "readonly", (s) => s.get(KEY));
    return typeof v === "string" ? v : null;
  } catch {
    return memory;
  }
}

export async function setToken(token: string): Promise<void> {
  memory = token;
  const f = factory();
  if (!f) return;
  try {
    await withStore(f, "readwrite", (s) => s.put(token, KEY));
  } catch {
    // The memory copy above keeps this page signed in; the next reload asks for a new code.
  }
}

export async function clearToken(): Promise<void> {
  memory = null;
  const f = factory();
  if (!f) return;
  try {
    await withStore(f, "readwrite", (s) => s.delete(KEY));
  } catch {
    // Nothing else to clear; the memory copy is already gone.
  }
}
