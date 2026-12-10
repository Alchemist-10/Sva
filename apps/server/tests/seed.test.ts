import { auditLog, user } from "@sva/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminEmails } from "../src/env";
import { DEV_ADMIN_EMAIL, seedAdmins } from "../src/seed";
import { BASE_URL, bearer, createTestCtx, createTestUser, signInTestUser, type TestCtx } from "./helpers/auth";

const role = async (t: TestCtx, email: string) => (await t.db.select({ r: user.role }).from(user).where(eq(user.email, email)))[0]?.r;

describe("adminEmails", () => {
  it("parses, trims, lowercases and de-duplicates", () => {
    expect(adminEmails({ SVA_ADMIN_EMAILS: " A@example.test, a@example.test,,b@example.test,nope " })).toEqual(["a@example.test", "b@example.test"]);
  });
});

describe.skipIf(!BASE_URL)("seedAdmins", () => {
  let t: TestCtx;
  beforeAll(async () => {
    t = await createTestCtx({ adminEmails: "lead@example.test" });
  });
  afterAll(() => t?.close());

  it("promotes only verified listed accounts, idempotently", async () => {
    await createTestUser(t.db, { email: "v@example.test", verified: true });
    await createTestUser(t.db, { email: "u@example.test", verified: false });
    await createTestUser(t.db, { email: "other@example.test", verified: true });
    const first = await seedAdmins(t.db, ["V@example.test", "u@example.test"]);
    expect(first).toHaveLength(1);
    expect(await role(t, "v@example.test")).toBe("admin");
    expect(await role(t, "u@example.test")).toBe("user");
    expect(await role(t, "other@example.test")).toBe("user");
    expect(await seedAdmins(t.db, ["v@example.test", "u@example.test"])).toEqual([]);
    expect(await t.db.select().from(auditLog).where(eq(auditLog.action, "admin.promote"))).toHaveLength(1);
  });

  it("promotes a listed email once it signs in and verifies", async () => {
    const token = await signInTestUser(t, "lead@example.test");
    expect(await role(t, "lead@example.test")).toBe("admin");
    const me = (await (await t.app.request("/api/v1/me", bearer(token))).json()) as { role: string };
    expect(me.role).toBe("admin");
    await signInTestUser(t, "someone@example.test");
    expect(await role(t, "someone@example.test")).toBe("user");
  });

  it("creates the dev admin only in keyless dev", async () => {
    expect(await role(t, DEV_ADMIN_EMAIL)).toBeUndefined();
    await seedAdmins(t.db, [], { keylessDev: true });
    await seedAdmins(t.db, [], { keylessDev: true });
    expect(await t.db.select().from(user).where(eq(user.email, DEV_ADMIN_EMAIL))).toHaveLength(1);
    expect(await role(t, DEV_ADMIN_EMAIL)).toBe("admin");
  });
});
