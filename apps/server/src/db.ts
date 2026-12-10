import { createDb, type Db } from "@sva/db";

export type AppDb = Db;

let handle: ReturnType<typeof createDb> | undefined;

export function initDb(url: string, opts?: { max?: number }): AppDb {
  if (handle) throw new Error("database already initialised");
  handle = createDb(url, opts);
  return handle.db;
}

export function getDb(): AppDb {
  if (!handle) throw new Error("database not initialised; call initDb first");
  return handle.db;
}

export async function closeDb(): Promise<void> {
  const h = handle;
  handle = undefined;
  await h?.close();
}
