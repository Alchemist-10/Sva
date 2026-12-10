import { CARE_SCOPES } from "@sva/contracts";
import { careLinks, consentEvents, newId, subjects } from "@sva/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/middleware";
import { OWNER_ACTIONS, assertCan, can, type AuthAction } from "../src/authz/can";
import { BASE_URL, createTestCtx, createTestUser, type TestCtx } from "./helpers/auth";

const SUBJECT_ACTIONS: AuthAction[] = [...CARE_SCOPES, ...OWNER_ACTIONS];
const as = (id: string, role: "user" | "admin" = "user"): AuthUser => ({ id, email: "x@example.test", name: null, role, locale: null, timezone: null });

describe.skipIf(!BASE_URL)("can()", () => {
  let t: TestCtx;
  let owner: string, patient: string, carer: string, revoked: string, stranger: string, adminId: string, subject: string;

  beforeAll(async () => {
    t = await createTestCtx();
    [owner, patient, carer, revoked, stranger] = await Promise.all([1, 2, 3, 4, 5].map(() => createTestUser(t.db)));
    adminId = await createTestUser(t.db, { role: "admin" });
    subject = newId();
    await t.db.insert(subjects).values({ id: subject, ownerUserId: owner, claimedByUserId: patient, displayName: "Amma" });
    const [c] = await t.db
      .insert(consentEvents)
      .values({ userId: owner, subjectId: subject, purpose: "care_link", action: "granted", noticeVersion: "v1", noticeLocale: "en-IN", noticeHash: Buffer.alloc(32), channel: "web" })
      .returning({ id: consentEvents.id });
    const base = { subjectId: subject, grantedBy: owner, consentEventId: c!.id };
    await t.db.insert(careLinks).values({ ...base, granteeUserId: carer, scopes: ["view_summary", "receive_sos"] });
    await t.db.insert(careLinks).values({ ...base, granteeUserId: revoked, scopes: [...CARE_SCOPES], status: "revoked", revokedAt: new Date() });
  });
  afterAll(() => t?.close());

  it("lets the owner do every subject action", async () => {
    for (const a of SUBJECT_ACTIONS) expect([a, await can(t.db, as(owner), a, subject)]).toEqual([a, true]);
  });

  it("gives the claimed patient every care scope but no owner action", async () => {
    for (const a of CARE_SCOPES) expect([a, await can(t.db, as(patient), a, subject)]).toEqual([a, true]);
    for (const a of OWNER_ACTIONS) expect([a, await can(t.db, as(patient), a, subject)]).toEqual([a, false]);
  });

  it("limits an active caregiver to the scopes on the link", async () => {
    for (const a of SUBJECT_ACTIONS) {
      const want = a === "view_summary" || a === "receive_sos";
      expect([a, await can(t.db, as(carer), a, subject)]).toEqual([a, want]);
    }
  });

  it("denies revoked links, strangers and signed-out callers", async () => {
    for (const a of SUBJECT_ACTIONS) {
      expect([a, await can(t.db, as(revoked), a, subject)]).toEqual([a, false]);
      expect([a, await can(t.db, as(stranger), a, subject)]).toEqual([a, false]);
      expect([a, await can(t.db, null, a, subject)]).toEqual([a, false]);
    }
  });

  it("denies admins every subject action, even on a subject they own", async () => {
    const own = newId();
    await t.db.insert(subjects).values({ id: own, ownerUserId: adminId, displayName: "Self" });
    for (const s of [subject, own]) {
      for (const a of SUBJECT_ACTIONS) expect([a, await can(t.db, as(adminId, "admin"), a, s)]).toEqual([a, false]);
    }
    expect(await can(t.db, as(adminId, "admin"), "admin.manage")).toBe(true);
    expect(await can(t.db, as(owner), "admin.manage")).toBe(false);
  });

  it("denies everything on an erased or unknown subject", async () => {
    const gone = newId();
    await t.db.insert(subjects).values({ id: gone, ownerUserId: owner, displayName: "Gone" });
    await t.db.update(subjects).set({ erasedAt: new Date() }).where(eq(subjects.id, gone));
    expect(await can(t.db, as(owner), "view_summary", gone)).toBe(false);
    expect(await can(t.db, as(owner), "view_summary", newId())).toBe(false);
    expect(await can(t.db, as(owner), "view_summary")).toBe(false);
  });

  it("assertCan throws UNAUTHENTICATED or FORBIDDEN", async () => {
    await expect(assertCan(t.db, null, "view_summary", subject)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(assertCan(t.db, as(carer), "manage_circle", subject)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assertCan(t.db, as(carer), "view_summary", subject)).resolves.toBeUndefined();
  });
});
