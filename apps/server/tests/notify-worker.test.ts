import { auditLog, notificationOutbox } from "@sva/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLogger } from "../src/log";
import { registerChannel } from "../src/notify/channels";
import { enqueue } from "../src/notify/outbox";
import { startNotifyRuntime } from "../src/notify/scheduler";
import { claimDue, MAX_ATTEMPTS, nextAttemptAt, runOnce, startWorker } from "../src/notify/worker";
import { BASE_URL, createTestCtx, createTestUser, type TestCtx } from "./helpers/auth";
import { at, fakeChannel, T0 } from "./helpers/notify";

describe("nextAttemptAt", () => {
  it("doubles from 30 s and caps at 30 min", () => {
    const s = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => (nextAttemptAt(n, T0).getTime() - T0.getTime()) / 1000);
    expect(s).toEqual([30, 60, 120, 240, 480, 960, 1800, 1800]);
  });
});

describe("startNotifyRuntime", () => {
  it("is off under test and when NOTIFY_WORKER=off", async () => {
    const db = {} as never;
    const logger = createLogger(() => {});
    await startNotifyRuntime({ db, logger, env: { NODE_ENV: "test" } }).stop();
    await startNotifyRuntime({ db, logger, env: { NODE_ENV: "production", NOTIFY_WORKER: "off" } }).stop();
  });
});

describe.skipIf(!BASE_URL)("worker", () => {
  let t: TestCtx;
  let uid: string;
  let logs: string[];
  const offs: (() => void)[] = [];
  beforeAll(async () => {
    t = await createTestCtx();
    uid = await createTestUser(t.db);
  });
  afterAll(async () => t?.close());
  beforeEach(async () => {
    logs = [];
    await t.db.delete(notificationOutbox);
  });
  afterEach(() => offs.splice(0).forEach((f) => f()));

  const deps = (now: Date, batch = 10) => ({ db: t.db, logger: createLogger((l) => logs.push(l), "debug"), now: () => now, batch });
  const put = (key: string, o: { priority?: number; channel?: "push" | "telegram"; params?: Record<string, string> } = {}) =>
    enqueue(t.db, { channel: o.channel ?? "push", recipientUserId: uid, template: "missed_dose", params: o.params ?? { name: "Asha", time: "8:00 AM" }, priority: o.priority, dedupeKey: key }, T0);
  const row = async (id: string) => (await t.db.select().from(notificationOutbox).where(eq(notificationOutbox.id, id)))[0];

  it("two concurrent runs deliver each row exactly once", async () => {
    const fc = fakeChannel("push", async () => {
      await new Promise((r) => setTimeout(r, 5));
      return { ok: true };
    });
    offs.push(registerChannel(fc.sender));
    for (let i = 0; i < 12; i++) await put(`conc:${i}`);
    const [a, b] = await Promise.all([runOnce(deps(T0, 20)), runOnce(deps(T0, 20))]);
    expect(a.sent + b.sent).toBe(12);
    expect(fc.sent).toHaveLength(12);
    await runOnce(deps(at(3_600_000), 20));
    expect(fc.sent).toHaveLength(12);
  });

  it("retries with backoff, then goes dead after 6 attempts", async () => {
    offs.push(registerChannel(fakeChannel("push", () => ({ ok: false, retryable: true, reason: "provider_5xx" })).sender));
    const { id } = await put("retry:1");
    let now = T0;
    for (let n = 1; n < MAX_ATTEMPTS; n++) {
      expect(await runOnce(deps(now))).toEqual({ sent: 0, retried: 1, dead: 0 });
      const r = await row(id);
      expect(r?.status).toBe("pending");
      expect(r?.attempts).toBe(n);
      expect(r?.lastError).toBe("provider_5xx");
      expect(r?.nextAttemptAt.getTime()).toBe(nextAttemptAt(n, now).getTime());
      expect(await runOnce(deps(new Date(r!.nextAttemptAt.getTime() - 1)))).toEqual({ sent: 0, retried: 0, dead: 0 });
      now = r!.nextAttemptAt;
    }
    expect(await runOnce(deps(now))).toEqual({ sent: 0, retried: 0, dead: 1 });
    expect((await row(id))?.status).toBe("dead");
    expect((await row(id))?.attempts).toBe(MAX_ATTEMPTS);
  });

  it("non-retryable failure is dead at once and audited", async () => {
    offs.push(registerChannel(fakeChannel("push", () => ({ ok: false, retryable: false, reason: "not_linked" })).sender));
    const { id } = await put("nr:1");
    expect(await runOnce(deps(T0))).toEqual({ sent: 0, retried: 0, dead: 1 });
    expect((await row(id))?.lastError).toBe("not_linked");
    const a = await t.db.select().from(auditLog).where(eq(auditLog.resourceId, id));
    expect(a.map((x) => x.action)).toEqual(["notify.dead"]);
    expect(a[0]?.actorUserId).toBeNull();
  });

  it("unregistered channel is dead with channel_not_configured", async () => {
    const { id } = await put("nochan:1", { channel: "telegram" });
    await runOnce(deps(T0));
    expect(await row(id)).toMatchObject({ status: "dead", lastError: "channel_not_configured" });
  });

  it("a thrown sender error is retryable sender_error; free-text reasons are not stored", async () => {
    let n = 0;
    offs.push(registerChannel(fakeChannel("push", () => {
      n++;
      if (n === 1) throw new Error("socket hang up for Asha");
      return { ok: false, retryable: true, reason: "Asha has no phone" };
    }).sender));
    const { id } = await put("throw:1");
    await runOnce(deps(T0));
    expect((await row(id))?.lastError).toBe("sender_error");
    await runOnce(deps(at(3_600_000)));
    expect((await row(id))?.lastError).toBe("sender_error");
  });

  it("sent rows are never re-sent and are audited", async () => {
    const fc = fakeChannel("push");
    offs.push(registerChannel(fc.sender));
    const { id } = await put("sent:1");
    await runOnce(deps(T0));
    await runOnce(deps(at(10 * 3_600_000)));
    expect(fc.sent).toHaveLength(1);
    expect(fc.sent[0]?.msg.body).toBe("Asha's 8:00 AM dose is not reported yet.");
    expect(await row(id)).toMatchObject({ status: "sent", attempts: 1 });
    expect((await row(id))?.sentAt?.toISOString()).toBe(T0.toISOString());
    const a = await t.db.select().from(auditLog).where(eq(auditLog.resourceId, id));
    expect(a.map((x) => x.action)).toEqual(["notify.sent"]);
    expect(a[0]?.meta).toEqual({ outboxId: id, channel: "push", template: "missed_dose" });
  });

  it("recovers a row stuck in sending after 5 minutes", async () => {
    const { id } = await put("stuck:1");
    expect(await claimDue(t.db, T0, 10)).toHaveLength(1);
    expect(await claimDue(t.db, at(4 * 60_000), 10)).toHaveLength(0);
    const again = await claimDue(t.db, at(5 * 60_000 + 1), 10);
    expect(again.map((r) => r.id)).toEqual([id]);
  });

  it("claims priority 0 before priority 5", async () => {
    await put("p:5a", { priority: 5 });
    await put("p:5b", { priority: 5 });
    const sos = await put("p:0", { priority: 0 });
    const c = await claimDue(t.db, T0, 1);
    expect(c.map((r) => r.id)).toEqual([sos.id]);
  });

  it("uses the recipient locale", async () => {
    await t.db.execute(sql`UPDATE "user" SET locale = 'hi-IN' WHERE id = ${uid}`);
    const fc = fakeChannel("push");
    offs.push(registerChannel(fc.sender));
    await put("loc:1");
    await runOnce(deps(T0));
    await t.db.execute(sql`UPDATE "user" SET locale = NULL WHERE id = ${uid}`);
    expect(fc.sent[0]?.msg.body).toContain("खुराक");
  });

  it("logs and audit rows hold no params values or rendered text", async () => {
    const fc = fakeChannel("push");
    offs.push(registerChannel(fc.sender));
    const { id } = await put("log:1", { params: { name: "Zubeida", time: "9:15 PM" } });
    await runOnce(deps(T0));
    expect(fc.sent).toHaveLength(1);
    const all = logs.join("\n") + JSON.stringify(await t.db.select().from(auditLog).where(eq(auditLog.resourceId, id)));
    expect(logs.length).toBeGreaterThan(0);
    for (const bad of ["Zubeida", "9:15 PM", "not reported", fc.sent[0]!.msg.title]) expect(all).not.toContain(bad);
  });

  it("startWorker delivers and stop() waits for the batch", async () => {
    const fc = fakeChannel("push");
    offs.push(registerChannel(fc.sender));
    await put("sw:1");
    const w = startWorker({ ...deps(T0), intervalMs: 10 });
    for (let i = 0; i < 100 && fc.sent.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
    await w.stop();
    expect(fc.sent).toHaveLength(1);
  });
});
