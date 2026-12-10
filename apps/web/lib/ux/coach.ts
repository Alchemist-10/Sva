import { useCallback, useEffect, useRef, useState } from "react";
import { useProfiles, useSession } from "@/components/ProfileProvider";
import { openDb, request, transact } from "@/lib/db/idb";
import { StaleSessionError } from "@/lib/session/session";

// Coach marks are a short tour, not a manual. Longer lists are cut so a surface cannot stack a wall of tips.
export const MAX_COACH_MARKS = 3;

// Dismissals live in the existing "meta" store under their own prefix so reset never touches profile or device keys.
const PREFIX = "coachDismissed:";

export function coachKey(surface: string): string {
  return PREFIX + surface;
}

export function clampCoachSteps<T>(steps: readonly T[]): T[] {
  return steps.slice(0, MAX_COACH_MARKS);
}

export function isCoachDismissed(db: IDBDatabase, surface: string): Promise<boolean> {
  return transact(db, ["meta"], "readonly", async (t) => {
    const row = (await request(t.objectStore("meta").get(coachKey(surface)))) as { key: string; value: unknown } | undefined;
    return row?.value === true;
  });
}

export function dismissCoach(db: IDBDatabase, surface: string): Promise<void> {
  return transact(db, ["meta"], "readwrite", async (t) => {
    await request(t.objectStore("meta").put({ key: coachKey(surface), value: true }));
  });
}

// Clears every dismissal so tips can show again. Only keys under the coach prefix are removed.
export function resetAllCoachMarks(db: IDBDatabase): Promise<void> {
  return transact(db, ["meta"], "readwrite", async (t) => {
    const store = t.objectStore("meta");
    const keys = (await request(store.getAllKeys())) as IDBValidKey[];
    for (const k of keys) if (typeof k === "string" && k.startsWith(PREFIX)) await request(store.delete(k));
  });
}

// `dismissed` is null until the stored value is read, so a reload never flashes a dismissed tip.
// If IndexedDB is unavailable the tip works for this visit only and is not remembered.
export function useCoachMarks<T>(surface: string, steps: readonly T[]) {
  const { session } = useProfiles();
  const s = useSession();
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  const dbRef = useRef<Promise<IDBDatabase> | null>(null);

  useEffect(() => {
    let live = true;
    const opened = Promise.resolve().then(() => openDb());
    dbRef.current = opened;
    session
      .guard(
        s,
        opened.then((db) => isCoachDismissed(db, surface)),
      )
      .then((v) => live && setDismissed(v))
      .catch((e: unknown) => {
        if (live && !(e instanceof StaleSessionError)) setDismissed(false);
      });
    return () => {
      live = false;
      opened.then((db) => db.close()).catch(() => undefined);
    };
  }, [session, s, surface]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    dbRef.current?.then((db) => dismissCoach(db, surface)).catch(() => undefined);
  }, [surface]);

  return { marks: clampCoachSteps(steps), dismissed, dismiss };
}
