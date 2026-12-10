import { CARE_SCOPES, type CareScope } from "@sva/contracts";
import { careLinks, subjects } from "@sva/db";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { AuthUser } from "../auth/middleware";
import type { DbTx } from "../dbtx";
import { AppError } from "../errors";

// Actions only the subject's owner may take, on top of every care scope.
export const OWNER_ACTIONS = ["manage_circle", "subject.update", "subject.erase", "sos.trigger", "sos.cancel", "summary.publish"] as const;
export type OwnerAction = (typeof OWNER_ACTIONS)[number];
export type AuthAction = CareScope | OwnerAction | "admin.manage";

const isScope = (a: AuthAction): a is CareScope => (CARE_SCOPES as readonly string[]).includes(a);

// The only place that decides access. Admins never act on subject data (ADR 0005).
export async function can(db: DbTx, u: AuthUser | null, action: AuthAction, subjectId?: string): Promise<boolean> {
  if (!u) return false;
  if (action === "admin.manage") return u.role === "admin";
  if (u.role === "admin" || !subjectId) return false;

  const [s] = await db
    .select({ owner: subjects.ownerUserId, claimedBy: subjects.claimedByUserId })
    .from(subjects)
    .where(and(eq(subjects.id, subjectId), isNull(subjects.erasedAt)))
    .limit(1);
  if (!s) return false;
  if (s.owner === u.id) return true;
  if (!isScope(action)) return false;
  if (s.claimedBy === u.id) return true;

  const [link] = await db
    .select({ id: careLinks.id })
    .from(careLinks)
    .where(
      and(
        eq(careLinks.subjectId, subjectId),
        eq(careLinks.granteeUserId, u.id),
        eq(careLinks.status, "active"),
        sql`${careLinks.scopes} @> ARRAY[${action}]::text[]`,
      ),
    )
    .limit(1);
  return Boolean(link);
}

export async function assertCan(db: DbTx, u: AuthUser | null, action: AuthAction, subjectId?: string): Promise<void> {
  if (!u) throw new AppError("UNAUTHENTICATED", "Please sign in.");
  if (!(await can(db, u, action, subjectId))) throw new AppError("FORBIDDEN", "You do not have access to this.");
}
