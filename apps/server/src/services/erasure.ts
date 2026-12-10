import { ERASURE_SUBJECT_TABLES, ERASURE_USER_TABLES } from "@sva/db";
import { sql, type SQL } from "drizzle-orm";
import { audit } from "../audit";
import type { DbTx } from "../dbtx";

export type UserErasureHook = (tx: DbTx, userId: string) => Promise<void>;
const hooks: UserErasureHook[] = [];

// Feature modules (donors, blood requests) register extra clean-up that must run first.
export function registerUserErasureHook(fn: UserErasureHook): void {
  hooks.push(fn);
}

const id = (name: string) => sql.identifier(name);

// Registered for erasure because they identify a person, but they hold another
// system's id, not a Sva user id; their rows go through the table's user_id column.
export const FOREIGN_ID_COLUMNS = new Set(["telegram_links.telegram_user_id"]);
const inList = (xs: readonly string[]): SQL => sql.join(xs.map((x) => sql`${x}::uuid`), sql`, `);

async function eraseSubjects(tx: DbTx, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  for (const e of ERASURE_SUBJECT_TABLES) {
    if (e.action === "delete") {
      await tx.execute(sql`DELETE FROM ${id(e.table)} WHERE subject_id IN (${inList(ids)})`);
    } else if (e.action === "mark_erased") {
      // Kept as a tombstone because retained consent and audit rows point at it.
      await tx.execute(
        sql`UPDATE subjects SET erased_at = now(), display_name = 'Erased', claimed_by_user_id = NULL, updated_at = now() WHERE id IN (${inList(ids)})`,
      );
    }
  }
}

// Erases everything an account owns, in the caller's transaction. The user row is kept
// as an anonymised tombstone because consent events (retained proof) reference it.
export async function eraseAccount(tx: DbTx, userId: string, ipHash?: Buffer): Promise<{ erasedSubjectIds: string[] }> {
  for (const h of hooks) await h(tx, userId);

  const owned = await tx.execute<{ id: string }>(sql`SELECT id FROM subjects WHERE owner_user_id = ${userId} AND erased_at IS NULL`);
  const erasedSubjectIds = owned.rows.map((r) => r.id);
  await eraseSubjects(tx, erasedSubjectIds);

  for (const e of ERASURE_USER_TABLES) {
    if (e.table === "blood_requests") {
      // Other donors' matches point at this user's requests; remove them first.
      await tx.execute(sql`DELETE FROM blood_request_matches WHERE request_id IN (SELECT id FROM blood_requests WHERE requester_user_id = ${userId})`);
    }
    for (const col of e.columns) {
      if (FOREIGN_ID_COLUMNS.has(`${e.table}.${col}`)) continue;
      if (e.action === "delete") {
        await tx.execute(sql`DELETE FROM ${id(e.table)} WHERE ${id(col)} = ${userId}`);
      } else if (e.action === "anonymise" && e.table !== "user") {
        await tx.execute(sql`UPDATE ${id(e.table)} SET ${id(col)} = NULL WHERE ${id(col)} = ${userId}`);
      } else if (e.action === "mark_erased" && col === "claimed_by_user_id") {
        await tx.execute(sql`UPDATE subjects SET claimed_by_user_id = NULL, updated_at = now() WHERE claimed_by_user_id = ${userId}`);
      }
    }
  }

  await tx.execute(sql`
    UPDATE "user" SET
      email = ${`erased+${userId}@invalid`}, name = 'Erased account', email_verified = false, image = NULL,
      phone = NULL, locale = NULL, timezone = NULL, role = 'user', deleted_at = now(), updated_at = now()
    WHERE id = ${userId}`);

  await audit(tx, {
    actorUserId: null,
    actorRole: null,
    action: "account.erase",
    outcome: "ok",
    ipHash: ipHash ?? null,
    meta: { erasedSubjects: erasedSubjectIds.length },
  });
  return { erasedSubjectIds };
}
