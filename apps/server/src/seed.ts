import { newId, user, type Db } from "@sva/db";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { audit } from "./audit";

export const DEV_ADMIN_EMAIL = "admin@sva.local";

// Promotes listed accounts whose email is verified. Unverified or erased accounts are
// never promoted; running it again changes nothing.
export async function seedAdmins(
  db: Db,
  emails: readonly string[],
  opts: { keylessDev?: boolean; onlyUserId?: string } = {},
): Promise<string[]> {
  const list = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  return db.transaction(async (tx) => {
    if (opts.keylessDev) {
      await tx
        .insert(user)
        .values({ id: newId(), name: "Dev admin", email: DEV_ADMIN_EMAIL, emailVerified: true, role: "admin" })
        .onConflictDoNothing({ target: user.email });
      list.push(DEV_ADMIN_EMAIL);
    }
    if (list.length === 0) return [];
    const promoted = await tx
      .update(user)
      .set({ role: "admin" })
      .where(
        and(
          inArray(sql`lower(${user.email})`, list),
          eq(user.emailVerified, true),
          isNull(user.deletedAt),
          eq(user.role, "user"),
          opts.onlyUserId ? eq(user.id, opts.onlyUserId) : undefined,
        ),
      )
      .returning({ id: user.id });
    for (const p of promoted) {
      await audit(tx, { actorUserId: null, actorRole: null, action: "admin.promote", outcome: "ok", resourceType: "user", resourceId: p.id });
    }
    return promoted.map((p) => p.id);
  });
}
