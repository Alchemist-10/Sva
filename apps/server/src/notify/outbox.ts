import { notificationOutbox } from "@sva/db";
import { and, count, eq, inArray, like } from "drizzle-orm";
import type { DbTx } from "../dbtx";
import type { OutboxMessage, Params } from "./types";

// The dedupe key is the idempotency contract: callers build it from ids and enums only,
// for example `missed:<subjectId>:<occurrenceId>:<recipientId>:<channel>` or
// `sos:<sosId>:<recipientId>:<channel>`. Never put names or health content in a key.
const KEY = /^[A-Za-z0-9_.:-]{1,200}$/;
const PARAM_KEY = /^[a-zA-Z][A-Za-z0-9_]{0,39}$/;
const MAX_PARAM = 200;

export class OutboxParamError extends Error {}

export function checkParams(p: Params): void {
  const keys = Object.keys(p);
  if (keys.length > 20) throw new OutboxParamError("too many params");
  for (const k of keys) {
    if (!PARAM_KEY.test(k)) throw new OutboxParamError(`param key ${k} is not allowed`);
    const v: unknown = p[k];
    if (typeof v === "string") {
      if (v.length > MAX_PARAM) throw new OutboxParamError(`param ${k} is too long`);
    } else if (typeof v === "number") {
      if (!Number.isFinite(v)) throw new OutboxParamError(`param ${k} is not finite`);
    } else if (typeof v !== "boolean") throw new OutboxParamError(`param ${k} has a bad type`);
  }
}

export async function enqueue(tx: DbTx, msg: OutboxMessage, now: Date = new Date()): Promise<{ id: string; created: boolean }> {
  if (!KEY.test(msg.dedupeKey)) throw new OutboxParamError("dedupe key must be ids and enums only");
  checkParams(msg.params);
  const pr = msg.priority ?? 5;
  if (!Number.isInteger(pr) || pr < 0 || pr > 9) throw new OutboxParamError("priority must be 0 to 9");
  const ins = await tx
    .insert(notificationOutbox)
    .values({
      dedupeKey: msg.dedupeKey,
      channel: msg.channel,
      recipientUserId: msg.recipientUserId,
      subjectId: msg.subjectId ?? null,
      template: msg.template,
      params: msg.params,
      priority: pr,
      nextAttemptAt: msg.notBefore ?? now,
    })
    .onConflictDoNothing({ target: notificationOutbox.dedupeKey })
    .returning({ id: notificationOutbox.id });
  const first = ins[0];
  if (first) return { id: first.id, created: true };
  const old = await tx.select({ id: notificationOutbox.id }).from(notificationOutbox).where(eq(notificationOutbox.dedupeKey, msg.dedupeKey));
  const row = old[0];
  if (!row) throw new Error("outbox row vanished after conflict");
  return { id: row.id, created: false };
}

// Cancels rows that have not been delivered yet, for example when a dose is reported late.
export async function cancelByDedupePrefix(tx: DbTx, prefix: string): Promise<number> {
  if (!KEY.test(prefix)) throw new OutboxParamError("prefix must be ids and enums only");
  const esc = prefix.replace(/[\\%_]/g, (c) => `\\${c}`);
  const r = await tx
    .update(notificationOutbox)
    .set({ status: "cancelled", lockedAt: null })
    .where(and(like(notificationOutbox.dedupeKey, `${esc}%`), inArray(notificationOutbox.status, ["pending", "failed"])))
    .returning({ id: notificationOutbox.id });
  return r.length;
}

// Counts only, never row content (admin console).
export async function outboxStats(db: DbTx): Promise<{ channel: string; status: string; count: number }[]> {
  const rows = await db
    .select({ channel: notificationOutbox.channel, status: notificationOutbox.status, count: count() })
    .from(notificationOutbox)
    .groupBy(notificationOutbox.channel, notificationOutbox.status)
    .orderBy(notificationOutbox.channel, notificationOutbox.status);
  return rows.map((r) => ({ ...r, count: Number(r.count) }));
}

