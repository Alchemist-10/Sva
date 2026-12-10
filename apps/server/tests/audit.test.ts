import { auditLog } from "@sva/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuditMetaError, audit, checkAuditMeta } from "../src/audit";
import { BASE_URL, createTestCtx, type TestCtx } from "./helpers/auth";

describe("audit meta guard", () => {
  it("accepts ids, enums, counts and booleans", () => {
    expect(() => checkAuditMeta({ scope: "view_summary", count: 3, revoked: true, linkId: "0193b8a2-7c4e-7d21-9f3a-5b6c7d8e9f01", tags: ["a", "b"] })).not.toThrow();
  });

  it.each<[Record<string, string | number>, string]>([
    [{ email: "x" }, "sensitive key"],
    [{ userName: "x" }, "name key"],
    [{ note: "x" }, "note key"],
    [{ medicineLabel: "x" }, "medicine key"],
    [{ reason: "Amma felt dizzy" }, "free text with spaces"],
    [{ contact: "amma@example.test" }, "an email in a value"],
    [{ x: "a".repeat(101) }, "over 100 characters"],
    [{ "Bad-Key": 1 }, "bad key shape"],
  ])("rejects %o (%s)", (meta) => {
    expect(() => checkAuditMeta(meta)).toThrow(AuditMetaError);
  });
});

describe.skipIf(!BASE_URL)("audit()", () => {
  let t: TestCtx;
  beforeAll(async () => {
    t = await createTestCtx();
  });
  afterAll(() => t?.close());

  it("commits with the caller's transaction", async () => {
    await t.db.transaction(async (tx) => {
      await audit(tx, { actorUserId: null, actorRole: null, action: "test.commit", outcome: "ok", meta: { n: 1 } });
    });
    expect(await t.db.select().from(auditLog).where(eq(auditLog.action, "test.commit"))).toHaveLength(1);
  });

  it("rolls back when the caller's transaction aborts", async () => {
    await expect(
      t.db.transaction(async (tx) => {
        await audit(tx, { actorUserId: null, actorRole: null, action: "test.rollback", outcome: "ok" });
        throw new Error("abort");
      }),
    ).rejects.toThrow("abort");
    expect(await t.db.select().from(auditLog).where(eq(auditLog.action, "test.rollback"))).toEqual([]);
  });

  it("writes nothing when meta is rejected", async () => {
    await expect(audit(t.db, { actorUserId: null, actorRole: null, action: "test.bad", outcome: "ok", meta: { email: "x" } })).rejects.toThrow(AuditMetaError);
    await expect(audit(t.db, { actorUserId: null, actorRole: null, action: "Not An Action", outcome: "ok" })).rejects.toThrow(AuditMetaError);
    expect(await t.db.select().from(auditLog).where(eq(auditLog.action, "test.bad"))).toEqual([]);
  });
});
