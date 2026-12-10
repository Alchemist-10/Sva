import { EmergencyCardShareable, type SosRequest } from "@sva/contracts";
import { careLinks, emergencyCards, notificationOutbox, pushSubscriptions, sosEvents, subjects, telegramLinks } from "@sva/db";
import { and, eq, inArray, isNull, like, or } from "drizzle-orm";
import type { z } from "zod";
import { audit } from "../audit";
import type { AuthUser } from "../auth/middleware";
import { can } from "../authz/can";
import type { DbTx } from "../dbtx";
import { AppError } from "../errors";
import { enqueue } from "../notify/outbox";
import type { Channel } from "../notify/types";
import type { Actor } from "./care";
import { activeLinksWithScope } from "./care";

export const SOS_WINDOW_MS = 5_000;
const MAX_AGE_MS = 20 * 60_000;
const MAX_SKEW_MS = 2 * 60_000;
export const CARD_MAX_BYTES = 4096;

export type SosReq = z.infer<typeof SosRequest>;
export type Card = z.infer<typeof EmergencyCardShareable>;
export type SosStatus = "pending" | "sent" | "cancelled";
export interface SosResult {
  sosId: string;
  status: SosStatus;
  sendAfter: Date;
  recipientCount: number;
  replayed: boolean;
}
export interface CancelResult {
  sosId: string;
  status: SosStatus;
  cancelled: boolean;
}
// Called after authorization and dedupe so replays and strangers never use the owner's budget.
export type SosLimiter = (subjectId: string, userId: string) => void;

const base = (a: Actor) => ({ actorUserId: a.user.id, actorRole: a.user.role, requestId: a.requestId ?? null, ipHash: a.ipHash ?? null });

// The window starts at server receipt, never at the client's triggeredAt.
export const windowEnd = (createdAt: Date): Date => new Date(createdAt.getTime() + SOS_WINDOW_MS);

// The column is numeric(5,2): two decimals, about 1.1 km, coarser than the 110 m asked for.
export const coarse = (v: number): string => (Math.round(v * 100) / 100).toFixed(2);

export const alertKey = (sosId: string, uid: string, ch: Channel) => `sos:${sosId}:${uid}:${ch}`;
export const cancelKey = (sosId: string, uid: string, ch: Channel) => `soscancel:${sosId}:${uid}:${ch}`;

export function checkTriggeredAt(triggeredAt: string, now: Date): void {
  const t = Date.parse(triggeredAt);
  if (!Number.isFinite(t) || t < now.getTime() - MAX_AGE_MS || t > now.getTime() + MAX_SKEW_MS) {
    throw new AppError("INVALID_INPUT", "This alert is too old to send.", { status: 422 });
  }
}

// Strangers and admins get NOT_FOUND so the endpoint is not an oracle for subject ids;
// people already in the circle learn only that they lack the permission.
async function deny(tx: DbTx, u: AuthUser, subjectId: string): Promise<never> {
  if (u.role !== "admin") {
    const [s] = await tx.select({ claimedBy: subjects.claimedByUserId }).from(subjects).where(and(eq(subjects.id, subjectId), isNull(subjects.erasedAt))).limit(1);
    if (s) {
      if (s.claimedBy === u.id) throw new AppError("FORBIDDEN", "You do not have access to this.");
      const [l] = await tx
        .select({ id: careLinks.id })
        .from(careLinks)
        .where(and(eq(careLinks.subjectId, subjectId), eq(careLinks.granteeUserId, u.id), eq(careLinks.status, "active")))
        .limit(1);
      if (l) throw new AppError("FORBIDDEN", "You do not have access to this.");
    }
  }
  throw new AppError("NOT_FOUND", "Not found.");
}

async function channelsOf(tx: DbTx, uid: string): Promise<Channel[]> {
  const out: Channel[] = [];
  const [p] = await tx.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(and(eq(pushSubscriptions.userId, uid), isNull(pushSubscriptions.revokedAt))).limit(1);
  if (p) out.push("push");
  const [t] = await tx.select({ u: telegramLinks.userId }).from(telegramLinks).where(and(eq(telegramLinks.userId, uid), isNull(telegramLinks.unlinkedAt))).limit(1);
  if (t) out.push("telegram");
  return out;
}

const toResult = (e: { id: string; status: string; sendAfter: Date }, recipientCount: number, replayed: boolean): SosResult => ({
  sosId: e.id,
  status: e.status as SosStatus,
  sendAfter: e.sendAfter,
  recipientCount,
  replayed,
});

async function countAlerts(tx: DbTx, sosId: string): Promise<number> {
  const rows = await tx.select({ id: notificationOutbox.id }).from(notificationOutbox).where(like(notificationOutbox.dedupeKey, `sos:${sosId}:%`));
  return rows.length;
}

export async function createSos(tx: DbTx, a: Actor, subjectId: string, req: SosReq, now: Date = new Date(), limit?: SosLimiter): Promise<SosResult> {
  if (!(await can(tx, a.user, "sos.trigger", subjectId))) await deny(tx, a.user, subjectId);
  checkTriggeredAt(req.triggeredAt, now);
  const [old] = await tx.select().from(sosEvents).where(and(eq(sosEvents.subjectId, subjectId), eq(sosEvents.clientEventId, req.clientEventId))).limit(1);
  if (old) return toResult(old, await countAlerts(tx, old.id), true);
  limit?.(subjectId, a.user.id);

  const sendAfter = windowEnd(now);
  const [ev] = await tx
    .insert(sosEvents)
    .values({
      subjectId,
      clientEventId: req.clientEventId,
      triggeredBy: a.user.id,
      status: "pending",
      sendAfter,
      approxLat: req.location ? coarse(req.location.lat) : null,
      approxLng: req.location ? coarse(req.location.lng) : null,
      createdAt: now,
    })
    .onConflictDoNothing()
    .returning();
  if (!ev) {
    // A concurrent retry with the same clientEventId won the insert.
    const [w] = await tx.select().from(sosEvents).where(and(eq(sosEvents.subjectId, subjectId), eq(sosEvents.clientEventId, req.clientEventId))).limit(1);
    if (!w) throw new AppError("CONFLICT", "Please try again.", { retryable: true });
    return toResult(w, await countAlerts(tx, w.id), true);
  }

  let rows = 0;
  const people = await activeLinksWithScope(tx, subjectId, "receive_sos");
  let reached = 0;
  for (const p of people) {
    const chs = await channelsOf(tx, p.userId);
    if (chs.length) reached += 1;
    for (const ch of chs) {
      await enqueue(
        tx,
        { channel: ch, recipientUserId: p.userId, subjectId, template: "sos_alert", params: { sosId: ev.id, subjectId }, priority: 0, dedupeKey: alertKey(ev.id, p.userId, ch), notBefore: sendAfter },
        now,
      );
      rows += 1;
    }
  }
  await audit(tx, {
    ...base(a),
    action: "sos.create",
    outcome: "ok",
    subjectId,
    resourceType: "sos_event",
    resourceId: ev.id,
    meta: { recipients: reached, outboxRows: rows, withLocation: req.location !== null },
  });
  return toResult(ev, rows, false);
}

// Pending rows are cancelled under a status guard, so a row the worker already claimed
// (`sending`) or delivered is left alone and its recipient gets the follow-up instead.
export async function cancelSos(tx: DbTx, a: Actor, sosId: string, now: Date = new Date()): Promise<CancelResult> {
  const [ev] = await tx.select().from(sosEvents).where(eq(sosEvents.id, sosId)).for("update").limit(1);
  if (!ev) throw new AppError("NOT_FOUND", "Not found.");
  if (!(await can(tx, a.user, "sos.cancel", ev.subjectId))) await deny(tx, a.user, ev.subjectId);
  if (ev.status === "cancelled") return { sosId, status: "cancelled", cancelled: true };

  const prefix = `sos:${sosId}:`;
  const cancelled = await tx
    .update(notificationOutbox)
    .set({ status: "cancelled", lockedAt: null })
    .where(and(like(notificationOutbox.dedupeKey, `${prefix}%`), inArray(notificationOutbox.status, ["pending", "failed"])))
    .returning({ id: notificationOutbox.id });
  const out = await tx
    .select({ uid: notificationOutbox.recipientUserId, channel: notificationOutbox.channel })
    .from(notificationOutbox)
    .where(and(like(notificationOutbox.dedupeKey, `${prefix}%`), or(eq(notificationOutbox.status, "sending"), eq(notificationOutbox.status, "sent"))));

  const late = out.length > 0;
  let followUps = 0;
  for (const r of out) {
    if (!r.uid) continue;
    const ch = r.channel as Channel;
    // No dedicated "cancelled" template exists yet (notify is another ticket's file); the
    // neutral generic update never claims anything, and the params say what it is about.
    const e = await enqueue(
      tx,
      { channel: ch, recipientUserId: r.uid, subjectId: ev.subjectId, template: "generic_update", params: { sosId, subjectId: ev.subjectId, kind: "sos_cancelled" }, priority: 0, dedupeKey: cancelKey(sosId, r.uid, ch) },
      now,
    );
    if (e.created) followUps += 1;
  }
  const status: SosStatus = late ? "sent" : "cancelled";
  if (ev.status === "pending" || !ev.cancelledAt) {
    await tx.update(sosEvents).set({ status, cancelledAt: now }).where(eq(sosEvents.id, sosId));
  }
  await audit(tx, {
    ...base(a),
    action: "sos.cancel",
    outcome: "ok",
    subjectId: ev.subjectId,
    resourceType: "sos_event",
    resourceId: sosId,
    meta: { result: late ? "too_late" : "cancelled", cancelledRows: cancelled.length, followUps },
  });
  return { sosId, status, cancelled: !late };
}

// jsonb reorders object keys, so compare with keys sorted.
const canon = (v: unknown): string =>
  JSON.stringify(v ?? null, (_k, x: unknown) =>
    x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : x,
  );

const CARD_FIELDS = ["name", "birthYear", "bloodGroup", "allergies", "conditions", "medicines", "contacts", "preferredHospital", "notes"] as const;

export async function saveEmergencyCard(tx: DbTx, a: Actor, subjectId: string, card: Card, now: Date = new Date()): Promise<void> {
  if (!(await can(tx, a.user, "edit_emergency_card", subjectId))) await deny(tx, a.user, subjectId);
  const [old] = await tx.select({ fields: emergencyCards.fields }).from(emergencyCards).where(eq(emergencyCards.subjectId, subjectId)).for("update").limit(1);
  const prev = (old?.fields ?? {}) as Record<string, unknown>;
  const changed = CARD_FIELDS.filter((k) => canon(prev[k]) !== canon(card[k]));
  await tx
    .insert(emergencyCards)
    .values({ subjectId, fields: card, schemaVersion: 1, updatedBy: a.user.id, updatedAt: now })
    .onConflictDoUpdate({ target: emergencyCards.subjectId, set: { fields: card, schemaVersion: 1, updatedBy: a.user.id, updatedAt: now } });
  await audit(tx, {
    ...base(a),
    action: "emergency_card.update",
    outcome: "ok",
    subjectId,
    resourceType: "emergency_card",
    resourceId: subjectId,
    meta: { created: !old, fields: [...changed] },
  });
}
