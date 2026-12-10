import { notificationOutbox } from "@sva/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cancelByDedupePrefix, enqueue, OutboxParamError, outboxStats } from "../src/notify/outbox";
import { registerChannel } from "../src/notify/channels";
import { runOnce } from "../src/notify/worker";
import { createLogger } from "../src/log";
import { BASE_URL, createTestCtx, createTestUser, type TestCtx } from "./helpers/auth";
import { fakeChannel, T0 } from "./helpers/notify";

describe.skipIf(!BASE_URL)("outbox", () => {
  let t: TestCtx;
  let uid: string;
  beforeAll(async () => {
    t = await createTestCtx();
    uid = await createTestUser(t.db);
  });
  afterAll(async () => t?.close());

  const msg = (key: string) => ({ channel: "push" as const, recipientUserId: uid, template: "generic_update" as const, params: { n: 1 }, dedupeKey: key });

  it("enqueue is idempotent on the dedupe key", async () => {
    const a = await enqueue(t.db, msg("k:dup"), T0);
    const b = await enqueue(t.db, msg("k:dup"), T0);
    expect(a.created).toBe(true);
    expect(b).toEqual({ id: a.id, created: false });
    const rows = await t.db.select().from(notificationOutbox).where(eq(notificationOutbox.dedupeKey, "k:dup"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.nextAttemptAt.toISOString()).toBe(T0.toISOString());
  });

  it("rejects long params, bad keys and free-text dedupe keys", async () => {
    await expect(enqueue(t.db, { ...msg("k:long"), params: { x: "a".repeat(201) } })).rejects.toThrow(OutboxParamError);
    await expect(enqueue(t.db, { ...msg("k:obj"), params: { x: {} as unknown as string } })).rejects.toThrow(OutboxParamError);
    await expect(enqueue(t.db, msg("Amma felt dizzy"))).rejects.toThrow(OutboxParamError);
    await expect(enqueue(t.db, { ...msg("k:pr"), priority: 11 })).rejects.toThrow(OutboxParamError);
  });

  it("cancels by prefix and a cancelled row is never sent", async () => {
    await enqueue(t.db, msg("cancel:a:1"), T0);
    await enqueue(t.db, msg("cancel:a:2"), T0);
    await enqueue(t.db, msg("cancel:b:1"), T0);
    expect(await cancelByDedupePrefix(t.db, "cancel:a:")).toBe(2);
    const fc = fakeChannel("push");
    const off = registerChannel(fc.sender);
    await runOnce({ db: t.db, logger: createLogger(() => {}), now: () => T0, batch: 50 });
    off();
    const keys = (await t.db.select().from(notificationOutbox)).filter((r) => r.status === "sent").map((r) => r.dedupeKey);
    expect(keys).toContain("cancel:b:1");
    expect(keys).not.toContain("cancel:a:1");
    expect(keys).not.toContain("cancel:a:2");
  });

  it("outboxStats groups counts by channel and status", async () => {
    const s = await outboxStats(t.db);
    expect(s).toContainEqual({ channel: "push", status: "cancelled", count: 2 });
    for (const r of s) expect(Object.keys(r).sort()).toEqual(["channel", "count", "status"]);
    const sent = s.find((r) => r.status === "sent");
    expect(sent?.count).toBeGreaterThanOrEqual(1);
  });
});
