import { CareLink, CreateInviteResponse, ListLinksResponse, SubjectResponse } from "@sva/contracts";
import { auditLog, careLinks, consentEvents, invites, newId, subjects, user } from "@sva/db";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/middleware";
import { INVITE_TTL_MS, acceptInvite, activeLinksWithScope, createInvite, eraseSubject, hashInviteCode } from "../src/services/care";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth/betterAuth";
import { loadEnv } from "../src/env";
import { createLogger } from "../src/log";
import { BASE_URL, ORIGIN, SECRET, createTestCtx, signInTestUser, type TestCtx } from "./helpers/auth";

type Res = { status: number; json(): Promise<unknown> };
const code = async (r: Res) => ((await r.json()) as { error: { code: string } }).error.code;

describe.skipIf(!BASE_URL)("care circle API", () => {
  let t: TestCtx;
  const tok: Record<string, string> = {};
  const uid: Record<string, string> = {};

  const call = (method: string, path: string, who?: string, body?: unknown) =>
    t.app.request(`/api/v1${path}`, {
      method,
      headers: {
        ...(who ? { authorization: `Bearer ${tok[who]}` } : {}),
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  const audits = (action: string) => t.db.select().from(auditLog).where(eq(auditLog.action, action));
  const asUser = (who: string, role: "user" | "admin" = "user"): AuthUser => ({ id: uid[who]!, email: "x@example.test", name: null, role, locale: null, timezone: null });

  async function newSubject(owner = "owner"): Promise<string> {
    const id = newId();
    const r = await call("PUT", `/subjects/${id}`, owner, { displayName: "Amma", synthetic: true });
    expect(r.status).toBe(200);
    return id;
  }
  async function invite(subject: string, scopes = ["view_summary", "receive_sos"]) {
    const r = await call("POST", `/subjects/${subject}/invites`, "owner", { scopes, inviteeHint: null });
    expect(r.status).toBe(201);
    return CreateInviteResponse.parse(await r.json());
  }

  beforeAll(async () => {
    t = await createTestCtx({ adminEmails: "admin-care@example.test" });
    // OTP sends are capped at 5 per client; a second app on the same database has its own limiter.
    const env = loadEnv({ NODE_ENV: "test", DATABASE_URL: BASE_URL!, BETTER_AUTH_SECRET: SECRET, APP_ORIGIN: ORIGIN, SVA_ADMIN_EMAILS: "admin-care@example.test" });
    const logger = createLogger((l) => t.logs.push(l), "debug");
    const auth2 = createAuth(t.db, env, { sendOtp: async (email, c) => void t.sent.push({ email, code: c }) }, logger);
    const t2: TestCtx = { ...t, app: createApp({ db: t.db, logger, auth: auth2, secret: SECRET }) };
    for (const [i, w] of ["owner", "carer", "carer2", "stranger", "limited", "guesser"].entries()) {
      const email = `${w}-care@example.test`;
      tok[w] = await signInTestUser(i < 3 ? t : t2, email);
      const [u] = await t.db.select().from(user).where(eq(user.email, email));
      uid[w] = u!.id;
    }
    tok.admin = await signInTestUser(t2, "admin-care@example.test");
    const [a] = await t.db.select().from(user).where(eq(user.email, "admin-care@example.test"));
    uid.admin = a!.id;
    expect(a?.role).toBe("admin");
  });
  afterAll(() => t?.close());

  describe("subjects", () => {
    it("registers and renames for the owner; another user cannot take the id", async () => {
      const id = await newSubject();
      const r = await call("PUT", `/subjects/${id}`, "owner", { displayName: "Ammachi", synthetic: true });
      expect(SubjectResponse.parse(await r.json())).toMatchObject({ id, displayName: "Ammachi", isOwner: true });
      for (const who of ["stranger", "admin"]) {
        const d = await call("PUT", `/subjects/${id}`, who, { displayName: "Mine", synthetic: true });
        expect([who, d.status, await code(d)]).toEqual([who, 403, "FORBIDDEN"]);
      }
      const [s] = await t.db.select().from(subjects).where(eq(subjects.id, id));
      expect(s).toMatchObject({ ownerUserId: uid.owner, displayName: "Ammachi" });
      const rows = (await audits("subject.register")).filter((x) => x.subjectId === id);
      expect(rows).toHaveLength(2);
    });

    it("rejects signed-out calls and invalid names", async () => {
      const id = newId();
      const r = await call("PUT", `/subjects/${id}`, undefined, { displayName: "Amma", synthetic: true });
      expect([r.status, await code(r)]).toEqual([401, "UNAUTHENTICATED"]);
      const long = await call("PUT", `/subjects/${id}`, "owner", { displayName: "x".repeat(61), synthetic: true });
      expect(long.status).toBe(400);
    });
  });

  describe("invites", () => {
    it("returns a 6-digit code and stores only keyed hashes", async () => {
      const s = await newSubject();
      const inv = await invite(s);
      expect(inv.shortCode).toMatch(/^[0-9]{6}$/);
      const [row] = await t.db.select().from(invites).where(eq(invites.id, inv.inviteId));
      expect(row?.shortCodeHash).toEqual(hashInviteCode(SECRET, inv.shortCode));
      expect(row?.tokenHash).toEqual(hashInviteCode(SECRET, inv.token));
      const dump = JSON.stringify(row);
      expect(dump).not.toContain(inv.shortCode);
      expect(dump).not.toContain(inv.token);
      expect(new Date(inv.expiresAt).getTime() - row!.createdAt.getTime()).toBe(INVITE_TTL_MS);
      const [a] = (await audits("invite.create")).filter((x) => x.resourceId === inv.inviteId);
      expect(JSON.stringify(a)).not.toContain(inv.shortCode);
      const consent = await t.db.select().from(consentEvents).where(and(eq(consentEvents.subjectId, s), eq(consentEvents.purpose, "care_link")));
      expect(consent).toHaveLength(1);
      expect(t.logs.join("\n")).not.toContain(inv.shortCode);
      expect(t.logs.join("\n")).not.toContain(inv.token);
    });

    it("defaults to the four standard scopes when none are given", async () => {
      const s = await newSubject();
      const inv = await t.db.transaction((tx) => createInvite(tx, { user: asUser("owner") }, SECRET, { subjectId: s }));
      expect(inv.scopes.sort()).toEqual(["receive_missed_dose", "receive_sos", "view_adherence", "view_summary"]);
    });

    it("denies invite creation to caregivers, strangers, admins and signed-out callers", async () => {
      const s = await newSubject();
      const inv = await invite(s, ["view_summary", "manage_reminders"]);
      expect((await call("POST", `/invites/${inv.shortCode}/accept`, "carer")).status).toBe(200);
      const before = (await audits("invite.create")).length;
      for (const who of ["carer", "stranger", "admin"]) {
        const r = await call("POST", `/subjects/${s}/invites`, who, { scopes: ["view_summary"], inviteeHint: null });
        expect([who, r.status, await code(r)]).toEqual([who, 403, "FORBIDDEN"]);
      }
      const out = await call("POST", `/subjects/${s}/invites`, undefined, { scopes: ["view_summary"], inviteeHint: null });
      expect([out.status, await code(out)]).toEqual([401, "UNAUTHENTICATED"]);
      expect((await audits("invite.create")).length).toBe(before);
    });
  });

  describe("accept", () => {
    it("succeeds once, is idempotent for the same user and refuses everyone else", async () => {
      const s = await newSubject();
      const inv = await invite(s);
      const ok = await call("POST", `/invites/${inv.shortCode}/accept`, "carer");
      expect(ok.status).toBe(200);
      const link = CareLink.parse(await ok.json());
      expect(link).toMatchObject({ subjectId: s, granteeUserId: uid.carer, status: "active", scopes: ["view_summary", "receive_sos"] });

      const again = await call("POST", `/invites/${inv.token}/accept`, "carer");
      expect(CareLink.parse(await again.json()).id).toBe(link.id);
      expect(await t.db.select().from(careLinks).where(eq(careLinks.subjectId, s))).toHaveLength(1);

      const used = await call("POST", `/invites/${inv.shortCode}/accept`, "carer2");
      expect([used.status, await code(used)]).toEqual([409, "INVITE_USED"]);
      const okAudit = (await audits("invite.accept")).filter((x) => x.subjectId === s);
      expect(okAudit).toHaveLength(1);
    });

    it("gives NOT_FOUND for unknown codes, INVITE_EXPIRED past 72 h and CONFLICT for the owner", async () => {
      const s = await newSubject();
      const unknown = await call("POST", "/invites/000000/accept", "stranger");
      const inv = await invite(s);
      const forged = inv.shortCode === "999999" ? "999998" : "999999";
      const other = await call("POST", `/invites/${forged}/accept`, "stranger");
      expect([unknown.status, other.status]).toEqual([404, 404]);

      const own = await call("POST", `/invites/${inv.shortCode}/accept`, "owner");
      expect([own.status, await code(own)]).toEqual([409, "CONFLICT"]);

      const late = new Date(Date.now() + INVITE_TTL_MS + 1000);
      await expect(acceptInvite(t.db, { user: asUser("carer2") }, SECRET, inv.shortCode, late)).rejects.toMatchObject({ code: "INVITE_EXPIRED" });
      const [row] = await t.db.select().from(invites).where(eq(invites.id, inv.inviteId));
      expect(row?.acceptedBy).toBeNull();

      const denied = await audits("invite.accept_denied");
      const reasons = denied.map((d) => (d.meta as { reason: string }).reason);
      expect(reasons).toEqual(expect.arrayContaining(["NOT_FOUND", "CONFLICT", "INVITE_EXPIRED", "INVITE_USED"]));
      for (const d of denied) {
        expect(d.outcome).toBe("denied");
        expect(Object.keys(d.meta as object)).toEqual(["reason"]);
      }
    });

    it("refuses a second active link for the same subject", async () => {
      const s = await newSubject();
      const a = await invite(s);
      const b = await invite(s);
      expect((await call("POST", `/invites/${a.shortCode}/accept`, "carer2")).status).toBe(200);
      const r = await call("POST", `/invites/${b.shortCode}/accept`, "carer2");
      expect([r.status, await code(r)]).toEqual([409, "CONFLICT"]);
      const [row] = await t.db.select().from(invites).where(eq(invites.id, b.inviteId));
      expect(row?.acceptedBy).toBeNull();
    });

    it("rate limits the 11th attempt in 15 minutes per user", async () => {
      for (let i = 0; i < 10; i++) expect((await call("POST", `/invites/12345${i}/accept`, "guesser")).status).toBe(404);
      const r = await call("POST", "/invites/123450/accept", "guesser");
      expect([r.status, await code(r)]).toEqual([429, "RATE_LIMITED"]);
      expect((await call("POST", "/invites/123450/accept", "stranger")).status).toBe(404);
    });
  });

  describe("links", () => {
    let s: string, linkId: string;
    beforeAll(async () => {
      s = await newSubject();
      const inv = await invite(s, ["view_summary", "receive_sos"]);
      linkId = CareLink.parse(await (await call("POST", `/invites/${inv.shortCode}/accept`, "carer")).json()).id;
      const inv2 = await invite(s, ["view_summary"]);
      expect((await call("POST", `/invites/${inv2.shortCode}/accept`, "limited")).status).toBe(200);
    });

    it("owner lists every link; a caregiver sees only their own; others get NOT_FOUND", async () => {
      const all = ListLinksResponse.parse(await (await call("GET", `/subjects/${s}/links`, "owner")).json());
      expect(all.links.map((l) => l.granteeUserId).sort()).toEqual([uid.carer, uid.limited].sort());
      expect(all.links.every((l) => l.granteeName === "Test" || l.granteeName?.endsWith("***"))).toBe(true);
      const mine = ListLinksResponse.parse(await (await call("GET", `/subjects/${s}/links`, "carer")).json());
      expect(mine.links.map((l) => l.id)).toEqual([linkId]);
      for (const who of ["stranger", "admin"]) expect((await call("GET", `/subjects/${s}/links`, who)).status).toBe(404);
      expect((await call("GET", `/subjects/${newId()}/links`, "owner")).status).toBe(404);
      expect((await call("GET", `/subjects/${s}/links`)).status).toBe(401);
    });

    it("scope changes take effect immediately and only the owner may make them", async () => {
      expect((await activeLinksWithScope(t.db, s, "receive_missed_dose")).map((x) => x.linkId)).toEqual([]);
      for (const who of ["carer", "limited", "stranger", "admin"]) {
        const r = await call("PATCH", `/links/${linkId}`, who, { scopes: ["receive_missed_dose"] });
        expect([who, r.status, await code(r)]).toEqual([who, 403, "FORBIDDEN"]);
      }
      expect((await call("PATCH", `/links/${linkId}`, "owner", { scopes: [] })).status).toBe(400);
      expect((await call("PATCH", `/links/${linkId}`, "owner", { scopes: ["view_summary", "bogus"] })).status).toBe(400);
      const r = await call("PATCH", `/links/${linkId}`, "owner", { scopes: ["receive_missed_dose", "receive_sos"] });
      expect(CareLink.parse(await r.json()).scopes).toEqual(["receive_missed_dose", "receive_sos"]);
      expect(await activeLinksWithScope(t.db, s, "receive_missed_dose")).toEqual([{ userId: uid.carer, linkId }]);
      expect((await activeLinksWithScope(t.db, s, "view_summary")).map((x) => x.userId)).toEqual([uid.limited]);
      expect((await audits("link.scopes_update")).filter((x) => x.resourceId === linkId)).toHaveLength(1);
    });

    it("revoke keeps the row, repeats safely, excludes the link and blocks patches", async () => {
      expect((await call("POST", `/links/${linkId}/revoke`, "stranger")).status).toBe(403);
      const r = await call("POST", `/links/${linkId}/revoke`, "owner");
      const l = CareLink.parse(await r.json());
      expect(l.status).toBe("revoked");
      const again = CareLink.parse(await (await call("POST", `/links/${linkId}/revoke`, "owner")).json());
      expect(again.revokedAt).toBe(l.revokedAt);
      expect((await audits("link.revoke")).filter((x) => x.resourceId === linkId)).toHaveLength(1);
      expect(await activeLinksWithScope(t.db, s, "receive_sos")).toEqual([]);
      const p = await call("PATCH", `/links/${linkId}`, "owner", { scopes: ["view_summary"] });
      expect([p.status, await code(p)]).toEqual([410, "LINK_REVOKED"]);
      expect(await t.db.select().from(careLinks).where(eq(careLinks.id, linkId))).toHaveLength(1);

      const inv = await invite(s);
      expect((await call("POST", `/invites/${inv.shortCode}/accept`, "carer")).status).toBe(200);
    });

    it("lets the grantee leave on their own", async () => {
      const [mine] = await t.db.select().from(careLinks).where(and(eq(careLinks.subjectId, s), eq(careLinks.granteeUserId, uid.limited!)));
      const r = await call("POST", `/links/${mine!.id}/revoke`, "limited");
      expect(CareLink.parse(await r.json()).status).toBe("revoked");
    });
  });

  describe("erase", () => {
    it("denies non-owners and leaves zero rows in every subject_id table it deletes from", async () => {
      const s = await newSubject();
      const inv = await invite(s);
      expect((await call("POST", `/invites/${inv.shortCode}/accept`, "carer2")).status).toBe(200);
      await invite(s);
      for (const who of ["carer2", "stranger", "admin"]) {
        const r = await call("DELETE", `/subjects/${s}`, who);
        expect([who, r.status, await code(r)]).toEqual([who, 403, "FORBIDDEN"]);
      }
      expect((await call("DELETE", `/subjects/${s}`)).status).toBe(401);
      expect((await call("DELETE", `/subjects/${s}`, "owner")).status).toBe(204);

      const tables = await t.db.execute<{ table_name: string }>(sql`
        SELECT c.table_name FROM information_schema.columns c
        JOIN information_schema.tables tb ON tb.table_name = c.table_name AND tb.table_schema = c.table_schema
        WHERE c.table_schema = 'public' AND tb.table_type = 'BASE TABLE' AND c.column_name = 'subject_id'`);
      expect(tables.rows.length).toBeGreaterThan(5);
      // Consent and audit rows are retained proof (SPEC 6.3); everything else must be gone.
      const RETAINED = new Set(["audit_log", "consent_events"]);
      for (const { table_name } of tables.rows) {
        const r = await t.db.execute<{ n: string }>(sql`SELECT count(*)::text AS n FROM ${sql.identifier(table_name)} WHERE subject_id = ${s}::uuid`);
        if (!RETAINED.has(table_name)) expect([table_name, r.rows[0]?.n]).toEqual([table_name, "0"]);
      }
      const [tomb] = await t.db.select().from(subjects).where(eq(subjects.id, s));
      expect(tomb).toMatchObject({ displayName: "Erased" });
      expect(tomb?.erasedAt).toBeInstanceOf(Date);
      expect((await audits("subject.erase")).filter((x) => x.subjectId === s)).toHaveLength(1);
      expect((await call("DELETE", `/subjects/${s}`, "owner")).status).toBe(403);
      expect((await call("PUT", `/subjects/${s}`, "owner", { displayName: "Back", synthetic: true })).status).toBe(403);
    });

    it("rolls back with no audit row when a step fails", async () => {
      const s = await newSubject();
      const before = (await audits("subject.erase")).length;
      await expect(
        t.db.transaction(async (tx) => {
          await eraseSubject(tx, { user: asUser("owner") }, s);
          throw new Error("boom");
        }),
      ).rejects.toThrow("boom");
      expect((await audits("subject.erase")).length).toBe(before);
      const [row] = await t.db.select().from(subjects).where(eq(subjects.id, s));
      expect(row?.erasedAt).toBeNull();
    });
  });

  it("activeLinksWithScope never includes the owner", async () => {
    const s = await newSubject();
    expect(await activeLinksWithScope(t.db, s, "receive_sos")).toEqual([]);
  });
});
