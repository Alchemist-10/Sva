import { ConsultationDraft } from "@/lib/consultation/model";
import { type Session, type SessionManager, StaleSessionError, reasonOf } from "@/lib/session/session";
import { EXPORT_STORES } from "./export";
import { PRECREATED_STORES, request, type StoreName, transact } from "./idb";
import { ACTIVE_PROFILE_KEY, addDemoProfiles, DEMO_PROFILES, isActive, Profile } from "./profiles";

// Every store a deletion may touch: the profile row, the active-profile pointer and
// every profile-scoped record store. Built from EXPORT_STORES so a store added there
// is deleted too (tests/deletion.test.ts fails if a store in idb.ts is missing).
export const DELETION_STORES = ["profiles", "meta", ...EXPORT_STORES.map((s) => s.store)] as const satisfies readonly StoreName[];
export type DeletionStore = (typeof DELETION_STORES)[number];
// Every store a delete transaction spans. The stores pre-created in v8 stay empty
// until their feature adds them to EXPORT_STORES; until then `remove` wipes any row
// of the deleted profile (or every row on reset) without listing them in the preview.
// A pre-created store leaves this wipe-only list once its feature adds it to EXPORT_STORES.
export const WIPE_STORES = [...DELETION_STORES, ...PRECREATED_STORES.filter((s) => !(DELETION_STORES as readonly StoreName[]).includes(s))] as const satisfies readonly StoreName[];

export type DeletionScope =
  | { kind: "consultation"; profileId: string; consultationId: string }
  | { kind: "profile"; profileId: string }
  | { kind: "reset" };

type Row = { key: IDBValidKey; value: unknown };
export type Snapshot = Record<DeletionStore, Row[]>;
type Keys = Record<DeletionStore, IDBValidKey[]>;

export type DeletionPreview = {
  scope: DeletionScope;
  // Display name of the profile whose records go (null for a reset).
  profileName: string | null;
  // The consultation being deleted (consultation scope only).
  consultation: ConsultationDraft | null;
  // Exact keys that will be removed, and their count per store.
  keys: Keys;
  counts: Record<DeletionStore, number>;
  // Notes are candidates rows; counted separately so the preview can name them.
  notes: number;
  // Consultation scope: verified instructions (plans, follow-ups, measurement tasks)
  // from this consultation that stay, with their quotes (#6).
  keptInstructions: number;
  // Profiles that are not touched (profile scope), or that are removed (reset).
  otherProfiles: string[];
  removedProfiles: string[];
};

export class DeletionRejected extends Error {
  constructor(readonly reason: "not_found" | "not_active" | "changed") {
    super(reason);
    this.name = "DeletionRejected";
  }
}

const field = (v: unknown, k: string): unknown => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined);
const INSTRUCTION_STORES = ["medicationPlans", "followUps", "measurementTasks"] as const;

// Pure: decides which rows a scope removes. Rules:
// - reset: every row of every store.
// - profile: the profile row, the active pointer if it names this profile, every row
//   with this profileId, and consultation-linked rows (revisions, consents) of its
//   consultations even if their own profileId were missing.
// - consultation: the draft, all its revisions, its consent and its candidates that
//   are not applied (unapplied suggestions and notes, which are unverified transcript
//   excerpts). Applied candidates and the plans, follow-ups and measurement tasks made
//   from them stay with their consultationId and quotes (#6), and so do their dose
//   reports, reminder times and snoozes.
export function selectKeys(scope: DeletionScope, snap: Snapshot): Keys {
  const out = Object.fromEntries(DELETION_STORES.map((s) => [s, [] as IDBValidKey[]])) as Keys;
  if (scope.kind === "reset") {
    for (const s of DELETION_STORES) out[s] = snap[s].map((r) => r.key);
    return out;
  }
  const pid = scope.profileId;
  if (scope.kind === "consultation") {
    const cid = scope.consultationId;
    out.consultations = snap.consultations.filter((r) => field(r.value, "id") === cid && field(r.value, "profileId") === pid).map((r) => r.key);
    if (out.consultations.length === 0) return out;
    for (const s of ["transcriptRevisions", "consents"] as const) out[s] = snap[s].filter((r) => field(r.value, "consultationId") === cid).map((r) => r.key);
    out.candidates = snap.candidates
      .filter((r) => field(r.value, "consultationId") === cid && field(r.value, "profileId") === pid && field(r.value, "state") !== "applied")
      .map((r) => r.key);
    return out;
  }
  out.profiles = snap.profiles.filter((r) => field(r.value, "id") === pid).map((r) => r.key);
  out.meta = snap.meta.filter((r) => r.key === ACTIVE_PROFILE_KEY && field(r.value, "value") === pid).map((r) => r.key);
  const cids = new Set(snap.consultations.filter((r) => field(r.value, "profileId") === pid).map((r) => field(r.value, "id")));
  for (const { store, via } of EXPORT_STORES)
    out[store] = snap[store]
      .filter((r) => field(r.value, "profileId") === pid || (via === "consultation" && cids.has(field(r.value, "consultationId"))))
      .map((r) => r.key);
  return out;
}

async function snapshot(t: IDBTransaction): Promise<Snapshot> {
  const snap = {} as Snapshot;
  for (const s of DELETION_STORES) {
    const store = t.objectStore(s);
    const [keys, values] = await Promise.all([request(store.getAllKeys()), request(store.getAll())]);
    snap[s] = keys.map((key, i) => ({ key, value: values[i] }));
  }
  return snap;
}

const names = (rows: Row[]) => rows.flatMap((r) => {
  const p = Profile.safeParse(r.value);
  return p.success ? [p.data.displayName] : [];
});

function previewOf(scope: DeletionScope, snap: Snapshot): DeletionPreview {
  const keys = selectKeys(scope, snap);
  const pid = scope.kind === "reset" ? null : scope.profileId;
  const profile = pid ? snap.profiles.find((r) => field(r.value, "id") === pid) : undefined;
  const p = profile ? Profile.safeParse(profile.value) : null;
  if (pid && !p?.success) throw new DeletionRejected("not_found");
  let consultation: ConsultationDraft | null = null;
  let keptInstructions = 0;
  if (scope.kind === "consultation") {
    const row = snap.consultations.find((r) => field(r.value, "id") === scope.consultationId && field(r.value, "profileId") === pid);
    const d = ConsultationDraft.safeParse(row?.value);
    if (!d.success) throw new DeletionRejected("not_found");
    consultation = d.data;
    for (const s of INSTRUCTION_STORES)
      keptInstructions += snap[s].filter((r) => field(r.value, "consultationId") === scope.consultationId && field(r.value, "profileId") === pid).length;
  }
  const removed = new Set(keys.candidates.map((k) => JSON.stringify(k)));
  const notes = snap.candidates.filter((r) => removed.has(JSON.stringify(r.key)) && field(field(r.value, "proposal"), "kind") === "note").length;
  return {
    scope,
    profileName: p?.success ? p.data.displayName : null,
    consultation,
    keys,
    counts: Object.fromEntries(DELETION_STORES.map((s) => [s, countable(s, keys[s]).length])) as Record<DeletionStore, number>,
    notes,
    keptInstructions,
    otherProfiles: scope.kind === "reset" ? [] : names(snap.profiles.filter((r) => field(r.value, "id") !== pid)),
    removedProfiles: scope.kind === "reset" ? names(snap.profiles) : scope.kind === "profile" ? names(profile ? [profile] : []) : [],
  };
}

// Coach dismissals (lib/ux/coach.ts) change whenever a tip is dismissed, so they are left out
// of the counts and the staleness check. A reset still deletes them with the rest of meta.
const COACH_PREFIX = "coachDismissed:";
const countable = (s: DeletionStore, keys: IDBValidKey[]) => (s === "meta" ? keys.filter((k) => !(typeof k === "string" && k.startsWith(COACH_PREFIX))) : keys);
const same = (a: Keys, b: Keys) => DELETION_STORES.every((s) => JSON.stringify(countable(s, a[s])) === JSON.stringify(countable(s, b[s])));

export class DeletionRepository {
  constructor(
    private readonly db: IDBDatabase,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // Read only: what `remove` would delete, computed in one readonly transaction.
  preview(scope: DeletionScope): Promise<DeletionPreview> {
    return transact(this.db, [...DELETION_STORES], "readonly", async (t) => previewOf(scope, await snapshot(t)));
  }

  // Deletes exactly what `preview` showed, in ONE readwrite transaction over every
  // affected store; any failure aborts it, so nothing is removed. A profile or
  // consultation delete runs only while that profile is still the active one, and
  // only if the rows still match the preview. A reset then adds the demo profiles
  // and selects the first one, the same state as "Open demo profiles" on a fresh install.
  remove(preview: DeletionPreview, activeProfileId: string | null): Promise<DeletionPreview> {
    const { scope } = preview;
    const base = this.now().getTime();
    return transact(this.db, [...WIPE_STORES], "readwrite", async (t) => {
      if (scope.kind !== "reset" && (scope.profileId !== activeProfileId || !(await isActive(t, scope.profileId))))
        throw new DeletionRejected("not_active");
      const now = previewOf(scope, await snapshot(t));
      if (!same(now.keys, preview.keys)) throw new DeletionRejected("changed");
      for (const s of DELETION_STORES) for (const k of now.keys[s]) await request(t.objectStore(s).delete(k));
      if (scope.kind !== "consultation")
        for (const s of PRECREATED_STORES) {
          const store = t.objectStore(s);
          const keys = scope.kind === "reset" ? await request(store.getAllKeys()) : await request(store.index("profileId").getAllKeys(scope.profileId));
          for (const k of keys) await request(store.delete(k));
        }
      if (scope.kind === "reset") {
        await addDemoProfiles(t, base);
        await request(t.objectStore("meta").put({ key: ACTIVE_PROFILE_KEY, value: DEMO_PROFILES[0].id }));
      }
      return now;
    });
  }
}

// Confirms a deletion prepared in session `s` (#26): a preview from another session
// is refused. The profile's in-flight work (capture, requests, playback, open
// previews) is cancelled first by starting a new session, and the delete then runs
// through `commit` for that session's profile, so it can never run for a profile
// selected later. A reset with no active profile runs under `guard`.
export async function confirmDeletion<T>(m: SessionManager, s: Session, write: (profileId: string | null) => Promise<T>): Promise<T> {
  if (!m.isCurrent(s)) throw new StaleSessionError(reasonOf(s.signal));
  const next = m.invalidate("cancel");
  return next.profileId === null ? m.guard(next, write(null)) : m.commit(next, write);
}
