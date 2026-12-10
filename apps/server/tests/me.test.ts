import { DeleteMeResponse, MeResponse } from "@sva/contracts";
import {
  auditLog, careLinks, consentEvents, ERASURE_USER_TABLES, newId, pushSubscriptions, session, subjects, telegramLinks, user,
} from "@sva/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { audit } from "../src/audit";
import { FOREIGN_ID_COLUMNS } from "../src/services/erasure";
import { BASE_URL, bearer, createTestCtx, createTestUser, signInTestUser, type TestCtx } from "./helpers/auth";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4/;

describe.skipIf(!BASE_URL)("/api/v1/me", () => {
  let t: TestCtx;
  beforeAll(async () => {
    t = await createTestCtx();
  });
  afterAll(() => t?.close());

  it("returns 401 UNAUTHENTICATED when signed out or with a bad token", async () => {
    for (const init of [{}, bearer("not-a-token")]) {
      const res = await t.app.request("/api/v1/me", init);
      expect(res.status).toBe(401);
      const body = (await res.json()) as { error: { code: string }; requestId: string };
      expect(body.error.code).toBe("UNAUTHENTICATED");
      expect(body.requestId).toMatch(V4);
    }
  });

  it("returns 401 for a banned or soft-deleted user with a live session", async () => {
    for (const change of [{ banned: true }, { deletedAt: new Date() }]) {
      const email = `tester-${newId()}@example.test`;
      const token = await signInTestUser(t, email);
      expect((await t.app.request("/api/v1/me", bearer(token))).status).toBe(200);
      await t.db.update(user).set(change).where(eq(user.email, email));
      expect((await t.app.request("/api/v1/me", bearer(token))).status).toBe(401);
    }
  });

  it("patches profile fields and rejects invalid input", async () => {
    const token = await signInTestUser(t, "tester-patch@example.test");
    const ok = await t.app.request("/api/v1/me", {
      method: "PATCH",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ locale: "ml-IN", timezone: "Asia/Kolkata", phone: "+919000000001" }),
    });
    expect(ok.status).toBe(200);
    expect(MeResponse.parse(await ok.json())).toMatchObject({ locale: "ml-IN", timezone: "Asia/Kolkata", phone: "+919000000001" });
    for (const body of [{ role: "admin" }, {}, { phone: "12345" }]) {
      const bad = await t.app.request("/api/v1/me", {
        method: "PATCH",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(bad.status).toBe(400);
    }
    const [u] = await t.db.select().from(user).where(eq(user.email, "tester-patch@example.test"));
    expect(u?.role).toBe("user");
  });

  it("erases the account: subjects, sessions and links go, consent stays, audit is anonymised", async () => {
    const email = "tester-erase@example.test";
    const token = await signInTestUser(t, email);
    const [me] = await t.db.select().from(user).where(eq(user.email, email));
    const uid = me!.id;
    const other = await createTestUser(t.db);
    const mine = newId();
    const theirs = newId();
    await t.db.insert(subjects).values([
      { id: mine, ownerUserId: uid, displayName: "Amma" },
      { id: theirs, ownerUserId: other, claimedByUserId: uid, displayName: "Achan" },
    ]);
    const [c] = await t.db
      .insert(consentEvents)
      .values({ userId: uid, subjectId: mine, purpose: "care_link", action: "granted", noticeVersion: "v1", noticeLocale: "en-IN", noticeHash: Buffer.alloc(32), channel: "web" })
      .returning({ id: consentEvents.id });
    await t.db.insert(careLinks).values({ subjectId: mine, granteeUserId: other, scopes: ["view_summary"], grantedBy: uid, consentEventId: c!.id });
    await t.db.insert(telegramLinks).values({ userId: uid, telegramUserId: 42n, chatId: 42n });
    await t.db.insert(pushSubscriptions).values({ userId: uid, endpoint: "https://push.example.test/e1", p256dh: "k", auth: "a", platform: "android" });
    await audit(t.db, { actorUserId: uid, actorRole: "user", action: "care_link.create", outcome: "ok", subjectId: mine });

    const res = await t.app.request("/api/v1/me", { method: "DELETE", ...bearer(token) });
    expect(res.status).toBe(200);
    expect(DeleteMeResponse.parse(await res.json())).toEqual({ deleted: true, erasedSubjectIds: [mine] });

    const [after] = await t.db.select().from(user).where(eq(user.id, uid));
    expect(after).toMatchObject({ name: "Erased account", phone: null, emailVerified: false, role: "user" });
    expect(after?.email).not.toContain("tester-erase");
    expect(after?.deletedAt).toBeInstanceOf(Date);

    const [s1] = await t.db.select().from(subjects).where(eq(subjects.id, mine));
    expect(s1?.erasedAt).toBeInstanceOf(Date);
    expect(s1?.displayName).toBe("Erased");
    const [s2] = await t.db.select().from(subjects).where(eq(subjects.id, theirs));
    expect(s2).toMatchObject({ erasedAt: null, claimedByUserId: null, displayName: "Achan" });

    expect(await t.db.select().from(session).where(eq(session.userId, uid))).toEqual([]);
    expect(await t.db.select().from(telegramLinks).where(eq(telegramLinks.telegramUserId, 42n))).toEqual([]);
    expect(await t.db.select().from(careLinks).where(eq(careLinks.subjectId, mine))).toEqual([]);
    expect(await t.db.select().from(consentEvents).where(eq(consentEvents.userId, uid))).toHaveLength(1);
    expect(await t.db.select().from(auditLog).where(eq(auditLog.actorUserId, uid))).toEqual([]);
    const erasure = await t.db.select().from(auditLog).where(eq(auditLog.action, "account.erase"));
    expect(erasure).toHaveLength(1);
    expect(erasure[0]?.ipHash).toBeInstanceOf(Buffer);

    // Every user-id column registered for erasure is clear, except retained consent and
    // erased subject tombstones (asserted above), which point at the anonymised user row.
    for (const e of ERASURE_USER_TABLES) {
      if (e.action === "retain" || e.action === "mark_erased" || e.table === "user") continue;
      for (const col of e.columns) {
        if (FOREIGN_ID_COLUMNS.has(`${e.table}.${col}`)) continue;
        const r = await t.db.execute<{ n: string }>(sql`SELECT count(*)::text AS n FROM ${sql.identifier(e.table)} WHERE ${sql.identifier(col)} = ${uid}`);
        expect([`${e.table}.${col}`, r.rows[0]?.n]).toEqual([`${e.table}.${col}`, "0"]);
      }
    }

    expect((await t.app.request("/api/v1/me", bearer(token))).status).toBe(401);
  });

  it("covers every user and subject column in the database with an erasure entry", async () => {
    const r = await t.db.execute<{ table_name: string; column_name: string }>(sql`
      SELECT c.table_name, c.column_name FROM information_schema.columns c
      JOIN information_schema.tables tb ON tb.table_name = c.table_name AND tb.table_schema = c.table_schema
      WHERE c.table_schema = 'public' AND tb.table_type = 'BASE TABLE' AND c.column_name LIKE '%user_id'`);
    const missing = r.rows.filter((x) => !ERASURE_USER_TABLES.some((e) => e.table === x.table_name && e.columns.includes(x.column_name)));
    expect(missing).toEqual([]);
  });
});
