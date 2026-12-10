import { auditLog, notificationOutbox, user, type Db } from "@sva/db";
import { and, eq, sql } from "drizzle-orm";
import type { DbTx } from "../dbtx";
import type { Logger } from "../log";
import { getChannel } from "./channels";
import { renderTemplate, resolveVars } from "./templates/index";
import { toLocale, type Channel, type Params, type SendResult, type TemplateId } from "./types";

export const MAX_ATTEMPTS = 6;
const BASE_MS = 30_000;
const CAP_MS = 30 * 60_000;
const STALE = "5 minutes";

export type ClaimedRow = {
  id: string;
  channel: Channel;
  recipientUserId: string | null;
  subjectId: string | null;
  template: TemplateId;
  params: Params;
  priority: number;
  attempts: number;
  locale: string | null;
};

export interface WorkerDeps {
  db: Db;
  logger: Logger;
  now?: () => Date;
  batch?: number;
  intervalMs?: number;
}

// 30 s, 1 min, 2 min, ... capped at 30 min; `attempts` counts the one that just failed.
export function nextAttemptAt(attempts: number, now: Date): Date {
  const ms = Math.min(BASE_MS * 2 ** Math.max(0, attempts - 1), CAP_MS);
  return new Date(now.getTime() + ms);
}

// One statement so FOR UPDATE SKIP LOCKED makes concurrent workers take disjoint rows.
// A row left in `sending` for over 5 minutes belongs to a crashed worker and is taken again.
export async function claimDue(db: DbTx, now: Date, limit: number): Promise<ClaimedRow[]> {
  const ts = now.toISOString();
  const r = await db.execute<ClaimedRow>(sql`
    UPDATE notification_outbox SET status = 'sending', locked_at = ${ts}::timestamptz
    WHERE id IN (
      SELECT id FROM notification_outbox
      WHERE (status IN ('pending', 'failed') AND next_attempt_at <= ${ts}::timestamptz)
         OR (status = 'sending' AND locked_at < ${ts}::timestamptz - interval '${sql.raw(STALE)}')
      ORDER BY priority, next_attempt_at
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, channel, recipient_user_id AS "recipientUserId", subject_id AS "subjectId",
      template, params, priority, attempts, locale`);
  return [...r.rows].sort((a, b) => a.priority - b.priority);
}

// Final states only. Ids and enums, never params or rendered text.
export async function auditDelivery(
  tx: DbTx,
  e: { action: "notify.sent" | "notify.dead"; outboxId: string; channel: Channel; template: TemplateId; subjectId: string | null; reason?: string },
): Promise<void> {
  const meta: Record<string, string> = { outboxId: e.outboxId, channel: e.channel, template: e.template };
  if (e.reason) meta.reason = e.reason;
  await tx.insert(auditLog).values({
    actorUserId: null,
    actorRole: null,
    action: e.action,
    outcome: e.action === "notify.sent" ? "ok" : "error",
    subjectId: e.subjectId,
    resourceType: "notification_outbox",
    resourceId: e.outboxId,
    meta,
  });
}

const REASON = /^[a-z0-9_]{1,40}$/;
const cleanReason = (r: string) => (REASON.test(r) ? r : "sender_error");

async function attemptSend(db: Db, row: ClaimedRow): Promise<SendResult> {
  const sender = getChannel(row.channel);
  if (!sender) return { ok: false, retryable: false, reason: "channel_not_configured" };
  if (!row.recipientUserId) return { ok: false, retryable: false, reason: "no_recipient" };
  try {
    let loc = row.locale;
    if (!loc) {
      const u = await db.select({ locale: user.locale }).from(user).where(eq(user.id, row.recipientUserId));
      loc = u[0]?.locale ?? null;
    }
    const locale = toLocale(loc);
    const vars = await resolveVars(db, { template: row.template, params: row.params, recipientUserId: row.recipientUserId, subjectId: row.subjectId, locale });
    const { title, body } = renderTemplate(row.template, locale, vars);
    return await sender.send({ template: row.template, title, body, priority: row.priority }, { recipientUserId: row.recipientUserId, locale });
  } catch {
    return { ok: false, retryable: true, reason: "sender_error" };
  }
}

type Outcome = "sent" | "retried" | "dead";

export async function deliver(deps: WorkerDeps, row: ClaimedRow, now: Date): Promise<Outcome> {
  const res = await attemptSend(deps.db, row);
  const attempts = row.attempts + 1;
  const reason = res.ok ? undefined : cleanReason(res.reason);
  const out: Outcome = res.ok ? "sent" : !res.retryable || attempts >= MAX_ATTEMPTS ? "dead" : "retried";
  const mine = and(eq(notificationOutbox.id, row.id), eq(notificationOutbox.status, "sending"));
  await deps.db.transaction(async (tx) => {
    if (out === "sent") {
      await tx.update(notificationOutbox).set({ status: "sent", attempts, sentAt: now, lockedAt: null, lastError: null }).where(mine);
    } else if (out === "dead") {
      await tx.update(notificationOutbox).set({ status: "dead", attempts, lockedAt: null, lastError: reason }).where(mine);
    } else {
      await tx
        .update(notificationOutbox)
        .set({ status: "pending", attempts, lockedAt: null, lastError: reason, nextAttemptAt: nextAttemptAt(attempts, now) })
        .where(mine);
    }
    if (out !== "retried") {
      await auditDelivery(tx, { action: out === "sent" ? "notify.sent" : "notify.dead", outboxId: row.id, channel: row.channel, template: row.template, subjectId: row.subjectId, reason });
    }
  });
  deps.logger.info("notify delivery", { meta: { outboxId: row.id, channel: row.channel, template: row.template, outcome: out, attempts, reason } });
  return out;
}

// Sequential on purpose: Telegram allows about one message per second per chat.
export async function runOnce(deps: WorkerDeps): Promise<{ sent: number; retried: number; dead: number }> {
  const now = (deps.now ?? (() => new Date()))();
  const rows = await claimDue(deps.db, now, deps.batch ?? 10);
  const res = { sent: 0, retried: 0, dead: 0 };
  for (const row of rows) res[await deliver(deps, row, now)] += 1;
  return res;
}

export function startWorker(deps: WorkerDeps): { stop(): Promise<void> } {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let current: Promise<unknown> = Promise.resolve();
  const tick = () => {
    if (stopped) return;
    current = runOnce(deps)
      .catch(() => deps.logger.error("notify worker tick failed"))
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, deps.intervalMs ?? 5_000);
      });
  };
  timer = setTimeout(tick, 0);
  return {
    async stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      await current;
    },
  };
}
