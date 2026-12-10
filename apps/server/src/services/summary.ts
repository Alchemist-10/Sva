import { CARE_SCOPES, CirclePerson, SharedSummary, type CareScope } from "@sva/contracts";
import { careLinks, consentEvents, sharedSummaries, sosEvents, subjects, type Db } from "@sva/db";
import { and, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import type { z } from "zod";
import { audit } from "../audit";
import type { AuthUser } from "../auth/middleware";
import { assertCan, can } from "../authz/can";
import type { DbTx } from "../dbtx";
import { AppError } from "../errors";
import type { Actor } from "./care";

export type Summary = z.infer<typeof SharedSummary>;
export type Person = z.infer<typeof CirclePerson>;

export const SUMMARY_KIND = "daily";
export const SUMMARY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const STALE_MS = 24 * 60 * 60 * 1000;
export const SOS_ACTIVE_MS = 60 * 60 * 1000;
const CONSENT_NOTICE_VERSION = "share_summary.v1";
const CONSENT_NOTICE_HASH = createHash("sha256").update(CONSENT_NOTICE_VERSION).digest();
const READ_SCOPES: readonly CareScope[] = ["view_summary", "view_adherence"];

const base = (a: Actor) => ({ actorUserId: a.user.id, actorRole: a.user.role, requestId: a.requestId ?? null, ipHash: a.ipHash ?? null });
const asScopes = (xs: readonly string[]): CareScope[] => xs.filter((s): s is CareScope => (CARE_SCOPES as readonly string[]).includes(s));

// Transaction-local, so a pooled connection never carries it into another request (RLS backstop).
async function setRlsUser(tx: DbTx, userId: string): Promise<void> {
  await tx.execute(sql`SELECT set_config('app.user_id', ${userId}, true)`);
}

// Strips whole fields the reader may not see. Values that remain are passed through verbatim:
// medicine labels and readings are never rewritten or interpreted.
export function filterSummaryByScopes(s: Summary, scopes: readonly CareScope[]): Summary {
  const sum = scopes.includes("view_summary");
  const adh = scopes.includes("view_adherence");
  return {
    schemaVersion: s.schemaVersion,
    subjectId: s.subjectId,
    localDate: s.localDate,
    timezone: s.timezone,
    generatedAt: s.generatedAt,
    doses: adh ? s.doses : [],
    nextFollowUp: sum ? s.nextFollowUp : null,
    readings: sum ? s.readings : null,
    emergencyCard: sum ? s.emergencyCard : null,
  };
}

async function latestConsent(tx: DbTx, userId: string, subjectId: string): Promise<{ id: string; action: string } | undefined> {
  const [c] = await tx
    .select({ id: consentEvents.id, action: consentEvents.action })
    .from(consentEvents)
    .where(and(eq(consentEvents.userId, userId), eq(consentEvents.subjectId, subjectId), eq(consentEvents.purpose, "share_summary")))
    .orderBy(desc(consentEvents.recordedAt))
    .limit(1);
  return c;
}

// Owner only. Publishing is the owner's act of sharing, so it reuses their latest
// share_summary consent or records one; consent rows are append-only.
export async function upsertSummary(
  tx: DbTx,
  a: Actor,
  subjectId: string,
  input: Summary,
  now: Date = new Date(),
): Promise<{ publishedAt: Date; expiresAt: Date }> {
  await setRlsUser(tx, a.user.id);
  await assertCan(tx, a.user, "summary.publish", subjectId);
  if (input.subjectId !== subjectId) throw new AppError("INVALID_INPUT", "This summary belongs to another profile.");
  const payload = SharedSummary.parse(input);
  const prev = await latestConsent(tx, a.user.id, subjectId);
  let consentId = prev?.action === "granted" ? prev.id : null;
  if (!consentId) {
    const [c] = await tx
      .insert(consentEvents)
      .values({
        userId: a.user.id,
        subjectId,
        purpose: "share_summary",
        action: "granted",
        noticeVersion: CONSENT_NOTICE_VERSION,
        noticeLocale: a.user.locale ?? "en-IN",
        noticeHash: CONSENT_NOTICE_HASH,
        channel: "web",
        recordedAt: now,
      })
      .returning({ id: consentEvents.id });
    consentId = c!.id;
  }
  const expiresAt = new Date(now.getTime() + SUMMARY_TTL_MS);
  const vals = { createdBy: a.user.id, consentEventId: consentId, schemaVersion: 1, payload, publishedAt: now, expiresAt, revokedAt: null };
  const [row] = await tx
    .insert(sharedSummaries)
    .values({ subjectId, kind: SUMMARY_KIND, ...vals })
    .onConflictDoUpdate({ target: [sharedSummaries.subjectId, sharedSummaries.kind], set: vals })
    .returning({ id: sharedSummaries.id });
  await audit(tx, {
    ...base(a),
    action: "summary.publish",
    outcome: "ok",
    subjectId,
    resourceType: "shared_summary",
    resourceId: row!.id,
    meta: { consentEventId: consentId, consentRecorded: prev?.action !== "granted" },
  });
  return { publishedAt: now, expiresAt };
}

async function currentRow(tx: DbTx, subjectId: string, now: Date): Promise<{ payload: Summary; publishedAt: Date } | null> {
  const [r] = await tx
    .select({ payload: sharedSummaries.payload, publishedAt: sharedSummaries.publishedAt })
    .from(sharedSummaries)
    .where(
      and(
        eq(sharedSummaries.subjectId, subjectId),
        eq(sharedSummaries.kind, SUMMARY_KIND),
        isNull(sharedSummaries.revokedAt),
        gt(sharedSummaries.expiresAt, now),
      ),
    )
    .limit(1);
  if (!r) return null;
  // Re-validated on the way out so a row that no longer fits the allowlist is never served.
  const p = SharedSummary.safeParse(r.payload);
  return p.success ? { payload: p.data, publishedAt: r.publishedAt } : null;
}

async function sosActive(tx: DbTx, subjectId: string, now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - SOS_ACTIVE_MS);
  const [r] = await tx
    .select({ id: sosEvents.id })
    .from(sosEvents)
    .where(
      and(
        eq(sosEvents.subjectId, subjectId),
        or(eq(sosEvents.status, "pending"), and(eq(sosEvents.status, "sent"), gt(sosEvents.createdAt, since))),
      ),
    )
    .limit(1);
  return Boolean(r);
}

async function toPerson(tx: DbTx, subjectId: string, displayName: string, scopes: CareScope[], now: Date): Promise<Person> {
  const cur = await currentRow(tx, subjectId, now);
  return CirclePerson.parse({
    subjectId,
    displayName,
    scopes,
    summary: cur ? filterSummaryByScopes(cur.payload, scopes) : null,
    publishedAt: cur ? cur.publishedAt.toISOString() : null,
    stale: cur ? now.getTime() - cur.publishedAt.getTime() > STALE_MS : false,
    sosActive: scopes.includes("receive_sos") ? await sosActive(tx, subjectId, now) : false,
  });
}

// The reader's effective scopes: everything for the owner and claimed patient, the link's
// scopes for a caregiver. Null for anyone else, admins included (ADR 0005).
async function readerScopes(tx: DbTx, u: AuthUser, subjectId: string): Promise<{ displayName: string; scopes: CareScope[] } | null> {
  if (u.role === "admin") return null;
  const allowed = (await can(tx, u, "view_summary", subjectId)) || (await can(tx, u, "view_adherence", subjectId));
  if (!allowed) return null;
  const [s] = await tx.select().from(subjects).where(and(eq(subjects.id, subjectId), isNull(subjects.erasedAt))).limit(1);
  if (!s) return null;
  if (s.ownerUserId === u.id || s.claimedByUserId === u.id) return { displayName: s.displayName, scopes: [...CARE_SCOPES] };
  const [l] = await tx
    .select({ scopes: careLinks.scopes })
    .from(careLinks)
    .where(and(eq(careLinks.subjectId, subjectId), eq(careLinks.granteeUserId, u.id), eq(careLinks.status, "active")))
    .limit(1);
  return l ? { displayName: s.displayName, scopes: asScopes(l.scopes) } : null;
}

// NOT_FOUND for every refusal so the endpoint is not an oracle for subject ids.
export async function getSummaryForUser(tx: DbTx, a: Actor, subjectId: string, now: Date = new Date()): Promise<Person> {
  await setRlsUser(tx, a.user.id);
  const r = await readerScopes(tx, a.user, subjectId);
  if (!r) throw new AppError("NOT_FOUND", "Not found.");
  const p = await toPerson(tx, subjectId, r.displayName, r.scopes, now);
  await audit(tx, {
    ...base(a),
    action: "summary.view",
    outcome: "ok",
    subjectId,
    resourceType: "shared_summary",
    meta: { found: p.summary !== null, stale: p.stale },
  });
  return p;
}

// Runs its own transactions so a refused read still leaves one committed audit row.
export async function viewSummary(db: Db, a: Actor, subjectId: string, now: Date = new Date()): Promise<Person> {
  try {
    return await db.transaction((tx) => getSummaryForUser(tx, a, subjectId, now));
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    await db.transaction((tx) => audit(tx, { ...base(a), action: "summary.view_denied", outcome: "denied", meta: { reason: e.code } }));
    throw e;
  }
}

// Only people the caller looks after through an active link with a read scope.
export async function listCircleForUser(tx: DbTx, a: Actor, now: Date = new Date()): Promise<Person[]> {
  await setRlsUser(tx, a.user.id);
  const people: Person[] = [];
  if (a.user.role !== "admin") {
    const rows = await tx
      .select({ subjectId: careLinks.subjectId, scopes: careLinks.scopes, displayName: subjects.displayName })
      .from(careLinks)
      .innerJoin(subjects, eq(subjects.id, careLinks.subjectId))
      .where(
        and(
          eq(careLinks.granteeUserId, a.user.id),
          eq(careLinks.status, "active"),
          isNull(subjects.erasedAt),
          sql`${careLinks.scopes} && ARRAY[${sql.join(READ_SCOPES.map((s) => sql`${s}`), sql`, `)}]::text[]`,
        ),
      )
      .orderBy(careLinks.createdAt);
    for (const r of rows) people.push(await toPerson(tx, r.subjectId, r.displayName, asScopes(r.scopes), now));
  }
  await audit(tx, { ...base(a), action: "circle.view", outcome: "ok", meta: { count: people.length } });
  return people;
}

// Unfiltered read for system jobs (Telegram digests, quick help); callers filter by scope.
export async function getLatestSummaryForSubject(db: DbTx, subjectId: string, now: Date = new Date()): Promise<{ payload: Summary; publishedAt: string } | null> {
  const r = await currentRow(db, subjectId, now);
  return r ? { payload: r.payload, publishedAt: r.publishedAt.toISOString() } : null;
}
