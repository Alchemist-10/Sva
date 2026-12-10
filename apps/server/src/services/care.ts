import { CARE_SCOPES, type CareScope } from "@sva/contracts";
import { ERASURE_SUBJECT_TABLES, careLinks, consentEvents, invites, newId, subjects, user, type Db } from "@sva/db";
import { and, desc, eq, isNull, lte, sql } from "drizzle-orm";
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { audit } from "../audit";
import type { AuthUser } from "../auth/middleware";
import { assertCan } from "../authz/can";
import type { DbTx } from "../dbtx";
import { AppError } from "../errors";

export const INVITE_TTL_MS = 72 * 60 * 60 * 1000;
export const DEFAULT_INVITE_SCOPES: readonly CareScope[] = ["view_summary", "view_adherence", "receive_sos", "receive_missed_dose"];
const CONSENT_NOTICE_VERSION = "care_link.v1";
const CONSENT_NOTICE_HASH = createHash("sha256").update(CONSENT_NOTICE_VERSION).digest();
const MAX_CODE_TRIES = 5;

export interface Actor {
  user: AuthUser;
  requestId?: string | null;
  ipHash?: Buffer | null;
}

export interface SubjectRow {
  id: string;
  displayName: string;
  synthetic: boolean;
  isOwner: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface LinkView {
  id: string;
  subjectId: string;
  subjectDisplayName: string;
  granteeUserId: string;
  granteeName: string | null;
  scopes: CareScope[];
  status: "active" | "revoked";
  createdAt: Date;
  revokedAt: Date | null;
}

export interface CreatedInvite {
  inviteId: string;
  token: string;
  shortCode: string;
  scopes: CareScope[];
  expiresAt: Date;
}

// Codes are only ever stored as a keyed hash, so a database leak does not reveal live invites.
export const hashInviteCode = (secret: string, code: string): Buffer => createHmac("sha256", secret).update(code).digest();

const base = (a: Actor) => ({ actorUserId: a.user.id, actorRole: a.user.role, requestId: a.requestId ?? null, ipHash: a.ipHash ?? null });
const isUniqueViolation = (e: unknown): boolean => {
  for (let x: unknown = e; x; x = (x as { cause?: unknown }).cause) if ((x as { code?: string }).code === "23505") return true;
  return false;
};
const asScopes = (xs: readonly string[]): CareScope[] => xs.filter((s): s is CareScope => (CARE_SCOPES as readonly string[]).includes(s));
const maskName = (name: string, email: string): string | null => {
  const n = name.trim();
  if (n) return Array.from(n).slice(0, 80).join("");
  const p = email.split("@")[0] ?? "";
  return p ? `${Array.from(p)[0]}***` : null;
};

export async function registerSubject(tx: DbTx, a: Actor, input: { id: string; displayName: string; synthetic: boolean }): Promise<SubjectRow> {
  if (a.user.role === "admin") throw new AppError("FORBIDDEN", "You do not have access to this.");
  const [s] = await tx.select().from(subjects).where(eq(subjects.id, input.id)).for("update").limit(1);
  if (s && (s.ownerUserId !== a.user.id || s.erasedAt)) throw new AppError("FORBIDDEN", "You do not have access to this.");
  const [row] = s
    ? await tx.update(subjects).set({ displayName: input.displayName, synthetic: input.synthetic, updatedAt: new Date() }).where(eq(subjects.id, input.id)).returning()
    : await tx.insert(subjects).values({ id: input.id, ownerUserId: a.user.id, displayName: input.displayName, synthetic: input.synthetic }).returning();
  if (!row) throw new AppError("INTERNAL_ERROR", "Could not save.");
  await audit(tx, { ...base(a), action: "subject.register", outcome: "ok", subjectId: row.id, resourceType: "subject", resourceId: row.id, meta: { created: !s } });
  return { id: row.id, displayName: row.displayName, synthetic: row.synthetic, isOwner: true, createdAt: row.createdAt, updatedAt: row.updatedAt };
}

// Deletes every subject-scoped row the erasure registry lists; consent and audit rows are
// retained proof and the subject stays as a tombstone they point at.
export async function eraseSubject(tx: DbTx, a: Actor, subjectId: string): Promise<void> {
  await assertCan(tx, a.user, "subject.erase", subjectId);
  for (const e of ERASURE_SUBJECT_TABLES) {
    if (e.action === "delete") await tx.execute(sql`DELETE FROM ${sql.identifier(e.table)} WHERE subject_id = ${subjectId}::uuid`);
  }
  await tx
    .update(subjects)
    .set({ erasedAt: new Date(), displayName: "Erased", claimedByUserId: null, updatedAt: new Date() })
    .where(eq(subjects.id, subjectId));
  await audit(tx, { ...base(a), action: "subject.erase", outcome: "ok", subjectId, resourceType: "subject", resourceId: subjectId });
}

export async function createInvite(
  tx: DbTx,
  a: Actor,
  secret: string,
  input: { subjectId: string; scopes?: readonly CareScope[]; inviteeHint?: string | null; channel?: "web" | "android" },
  now: Date = new Date(),
): Promise<CreatedInvite> {
  await assertCan(tx, a.user, "manage_circle", input.subjectId);
  const scopes = [...(input.scopes ?? DEFAULT_INVITE_SCOPES)];
  const [consent] = await tx
    .insert(consentEvents)
    .values({
      userId: a.user.id,
      subjectId: input.subjectId,
      purpose: "care_link",
      action: "granted",
      noticeVersion: CONSENT_NOTICE_VERSION,
      noticeLocale: a.user.locale ?? "en-IN",
      noticeHash: CONSENT_NOTICE_HASH,
      channel: input.channel ?? "web",
      recordedAt: now,
    })
    .returning({ id: consentEvents.id });
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);
  for (let i = 0; i < MAX_CODE_TRIES; i++) {
    const token = randomBytes(32).toString("base64url");
    const shortCode = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const id = newId();
    // A savepoint so a hash collision does not abort the caller's transaction.
    const ok = await tx
      .transaction(async (sp) => {
        await sp.insert(invites).values({
          id,
          subjectId: input.subjectId,
          createdBy: a.user.id,
          tokenHash: hashInviteCode(secret, token),
          shortCodeHash: hashInviteCode(secret, shortCode),
          scopes,
          inviteeHint: input.inviteeHint ?? null,
          expiresAt,
          createdAt: now,
        });
        return true;
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e)) return false;
        throw e;
      });
    if (!ok) continue;
    await audit(tx, {
      ...base(a),
      action: "invite.create",
      outcome: "ok",
      subjectId: input.subjectId,
      resourceType: "invite",
      resourceId: id,
      meta: { scopes, consentEventId: consent!.id },
    });
    return { inviteId: id, token, shortCode, scopes, expiresAt };
  }
  throw new AppError("CONFLICT", "Could not create an invite. Please try again.", { retryable: true });
}

async function linkView(tx: DbTx, linkId: string): Promise<LinkView> {
  const [r] = await tx
    .select({ l: careLinks, subjectName: subjects.displayName, name: user.name, email: user.email })
    .from(careLinks)
    .innerJoin(subjects, eq(subjects.id, careLinks.subjectId))
    .innerJoin(user, eq(user.id, careLinks.granteeUserId))
    .where(eq(careLinks.id, linkId))
    .limit(1);
  if (!r) throw new AppError("NOT_FOUND", "Not found.");
  return toView(r);
}

function toView(r: { l: typeof careLinks.$inferSelect; subjectName: string; name: string; email: string }): LinkView {
  return {
    id: r.l.id,
    subjectId: r.l.subjectId,
    subjectDisplayName: r.subjectName,
    granteeUserId: r.l.granteeUserId,
    granteeName: maskName(r.name, r.email),
    scopes: asScopes(r.l.scopes),
    status: r.l.status === "revoked" ? "revoked" : "active",
    createdAt: r.l.createdAt,
    revokedAt: r.l.revokedAt,
  };
}

async function acceptInTx(tx: DbTx, a: Actor, secret: string, code: string, now: Date): Promise<LinkView> {
  const hash = hashInviteCode(secret, code);
  const col = /^[0-9]{6}$/.test(code) ? invites.shortCodeHash : invites.tokenHash;
  const [inv] = await tx.select().from(invites).where(eq(col, hash)).for("update").limit(1);
  if (!inv || inv.cancelledAt) throw new AppError("NOT_FOUND", "This invite was not found.");
  if (inv.acceptedBy) {
    if (inv.acceptedBy !== a.user.id) throw new AppError("INVITE_USED", "This invite has already been used.");
    const [mine] = await tx
      .select({ id: careLinks.id })
      .from(careLinks)
      .where(and(eq(careLinks.subjectId, inv.subjectId), eq(careLinks.granteeUserId, a.user.id), eq(careLinks.status, "active")))
      .limit(1);
    if (!mine) throw new AppError("INVITE_USED", "This invite has already been used.");
    return linkView(tx, mine.id);
  }
  if (inv.expiresAt.getTime() <= now.getTime()) throw new AppError("INVITE_EXPIRED", "This invite has expired. Ask for a new one.");
  if (a.user.role === "admin") throw new AppError("FORBIDDEN", "You do not have access to this.");
  const [s] = await tx.select().from(subjects).where(eq(subjects.id, inv.subjectId)).limit(1);
  if (!s || s.erasedAt) throw new AppError("NOT_FOUND", "This invite was not found.");
  if (s.ownerUserId === a.user.id || s.claimedByUserId === a.user.id) throw new AppError("CONFLICT", "You already look after this profile.");
  const [active] = await tx
    .select({ id: careLinks.id })
    .from(careLinks)
    .where(and(eq(careLinks.subjectId, inv.subjectId), eq(careLinks.granteeUserId, a.user.id), eq(careLinks.status, "active")))
    .limit(1);
  if (active) throw new AppError("CONFLICT", "You are already in this care circle.");
  // The owner's consent recorded with this invite (same transaction, same timestamp).
  const [consent] = await tx
    .select({ id: consentEvents.id })
    .from(consentEvents)
    .where(
      and(
        eq(consentEvents.userId, inv.createdBy),
        eq(consentEvents.subjectId, inv.subjectId),
        eq(consentEvents.purpose, "care_link"),
        eq(consentEvents.action, "granted"),
        lte(consentEvents.recordedAt, inv.createdAt),
      ),
    )
    .orderBy(desc(consentEvents.recordedAt))
    .limit(1);
  if (!consent) throw new AppError("NOT_FOUND", "This invite was not found.");
  const used = await tx
    .update(invites)
    .set({ acceptedBy: a.user.id, acceptedAt: now })
    .where(and(eq(invites.id, inv.id), isNull(invites.acceptedBy)))
    .returning({ id: invites.id });
  if (used.length === 0) throw new AppError("INVITE_USED", "This invite has already been used.");
  const linkId = newId();
  await tx
    .insert(careLinks)
    .values({ id: linkId, subjectId: inv.subjectId, granteeUserId: a.user.id, scopes: inv.scopes, grantedBy: inv.createdBy, consentEventId: consent.id })
    .catch((e: unknown) => {
      if (isUniqueViolation(e)) throw new AppError("CONFLICT", "You are already in this care circle.");
      throw e;
    });
  await audit(tx, { ...base(a), action: "invite.accept", outcome: "ok", subjectId: inv.subjectId, resourceType: "care_link", resourceId: linkId, meta: { inviteId: inv.id } });
  return linkView(tx, linkId);
}

// Runs its own transactions so a refused accept still leaves one committed audit row.
export async function acceptInvite(db: Db, a: Actor, secret: string, code: string, now: Date = new Date()): Promise<LinkView> {
  try {
    return await db.transaction((tx) => acceptInTx(tx, a, secret, code, now));
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    await db.transaction((tx) => audit(tx, { ...base(a), action: "invite.accept_denied", outcome: "denied", meta: { reason: e.code } }));
    throw e;
  }
}

// Owner and claimed patient see every link; a caregiver sees only their own row. Anyone
// else gets NOT_FOUND so the endpoint is not an oracle for subject ids.
export async function listLinks(tx: DbTx, a: Actor, subjectId: string): Promise<LinkView[]> {
  const [s] = await tx.select().from(subjects).where(and(eq(subjects.id, subjectId), isNull(subjects.erasedAt))).limit(1);
  if (!s || a.user.role === "admin") throw new AppError("NOT_FOUND", "Not found.");
  const full = s.ownerUserId === a.user.id;
  const rows = await tx
    .select({ l: careLinks, subjectName: subjects.displayName, name: user.name, email: user.email })
    .from(careLinks)
    .innerJoin(subjects, eq(subjects.id, careLinks.subjectId))
    .innerJoin(user, eq(user.id, careLinks.granteeUserId))
    .where(and(eq(careLinks.subjectId, subjectId), full ? undefined : eq(careLinks.granteeUserId, a.user.id)))
    .orderBy(careLinks.createdAt);
  if (!full && rows.length === 0) throw new AppError("NOT_FOUND", "Not found.");
  return rows.map(toView);
}

async function loadLink(tx: DbTx, linkId: string) {
  const [l] = await tx.select().from(careLinks).where(eq(careLinks.id, linkId)).for("update").limit(1);
  if (!l) throw new AppError("NOT_FOUND", "Not found.");
  return l;
}

export async function updateLinkScopes(tx: DbTx, a: Actor, linkId: string, scopes: readonly CareScope[]): Promise<LinkView> {
  if (scopes.length === 0) throw new AppError("INVALID_INPUT", "Choose at least one permission, or remove the person instead.");
  const l = await loadLink(tx, linkId);
  await assertCan(tx, a.user, "manage_circle", l.subjectId);
  if (l.status === "revoked") throw new AppError("LINK_REVOKED", "This person no longer has access.");
  await tx.update(careLinks).set({ scopes: [...scopes], updatedAt: new Date() }).where(eq(careLinks.id, linkId));
  await audit(tx, { ...base(a), action: "link.scopes_update", outcome: "ok", subjectId: l.subjectId, resourceType: "care_link", resourceId: linkId, meta: { scopes: [...scopes] } });
  return linkView(tx, linkId);
}

// Owner or the grantee. Never deletes, so the partial unique index allows a later fresh link.
export async function revokeLink(tx: DbTx, a: Actor, linkId: string, now: Date = new Date()): Promise<LinkView> {
  const l = await loadLink(tx, linkId);
  if (l.granteeUserId !== a.user.id) await assertCan(tx, a.user, "manage_circle", l.subjectId);
  if (l.status === "revoked") return linkView(tx, linkId);
  await tx.update(careLinks).set({ status: "revoked", revokedAt: now, updatedAt: now }).where(eq(careLinks.id, linkId));
  await audit(tx, {
    ...base(a),
    action: "link.revoke",
    outcome: "ok",
    subjectId: l.subjectId,
    resourceType: "care_link",
    resourceId: linkId,
    meta: { byGrantee: l.granteeUserId === a.user.id },
  });
  return linkView(tx, linkId);
}

// Recipient lookup for notifications. The owner is not a link, so is never returned here.
export async function activeLinksWithScope(db: DbTx, subjectId: string, scope: CareScope): Promise<{ userId: string; linkId: string }[]> {
  return db
    .select({ userId: careLinks.granteeUserId, linkId: careLinks.id })
    .from(careLinks)
    .innerJoin(subjects, eq(subjects.id, careLinks.subjectId))
    .innerJoin(user, eq(user.id, careLinks.granteeUserId))
    .where(
      and(
        eq(careLinks.subjectId, subjectId),
        eq(careLinks.status, "active"),
        isNull(subjects.erasedAt),
        isNull(user.deletedAt),
        sql`${careLinks.scopes} @> ARRAY[${scope}]::text[]`,
      ),
    )
    .orderBy(careLinks.createdAt);
}
