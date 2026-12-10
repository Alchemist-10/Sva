import { CircleResponse, type CareScope } from "@sva/contracts";
import { auditLog, newId, user } from "@sva/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/middleware";
import { acceptInvite, createInvite } from "../src/services/care";
import { upsertSummary } from "../src/services/summary";
import { BASE_URL, ORIGIN, SECRET, createTestCtx, type TestCtx } from "./helpers/auth";

describe.skipIf(!BASE_URL)("GET /circle", () => {
  let t: TestCtx;
  const tok: Record<string, string> = {};
  const uid: Record<string, string> = {};
  const subj: Record<string, string> = {};
  const linkOf: Record<string, string> = {};

  const call = (method: string, path: string, who?: string) =>
    t.app.request(`/api/v1${path}`, { method, headers: who ? { authorization: `Bearer ${tok[who]}` } : {} });
  const asUser = (who: string): AuthUser => ({ id: uid[who]!, email: "x@example.test", name: null, role: "user", locale: null, timezone: null });
  const circle = async (who: string) => {
    const r = await call("GET", "/circle", who);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toContain("no-store");
    return CircleResponse.parse(await r.json()).people;
  };

  async function signIn(who: string, i: number): Promise<void> {
    const email = `${who.toLowerCase()}-circle@example.test`;
    const h = { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": `10.8.0.${i + 1}` };
    const n = t.sent.length;
    await t.app.request("/api/auth/email-otp/send-verification-otp", { method: "POST", headers: h, body: JSON.stringify({ email, type: "sign-in" }) });
    await new Promise((r) => setTimeout(r, 0));
    const otp = t.sent.slice(n).find((m) => m.email === email)!.code;
    const res = await t.app.request("/api/auth/sign-in/email-otp", { method: "POST", headers: h, body: JSON.stringify({ email, otp }) });
    expect(res.status).toBe(200);
    tok[who] = res.headers.get("set-auth-token")!;
    const [u] = await t.db.select().from(user).where(eq(user.email, email));
    uid[who] = u!.id;
  }

  async function subject(owner: string, name: string): Promise<string> {
    const id = newId();
    expect((await t.app.request(`/api/v1/subjects/${id}`, {
      method: "PUT",
      headers: { authorization: `Bearer ${tok[owner]}`, "content-type": "application/json" },
      body: JSON.stringify({ displayName: name, synthetic: true }),
    })).status).toBe(200);
    return id;
  }

  async function link(owner: string, s: string, who: string, scopes: CareScope[]): Promise<string> {
    const inv = await t.db.transaction((tx) => createInvite(tx, { user: asUser(owner) }, SECRET, { subjectId: s, scopes }));
    return (await acceptInvite(t.db, { user: asUser(who) }, SECRET, inv.token)).id;
  }

  const publish = (owner: string, s: string) =>
    t.db.transaction((tx) =>
      upsertSummary(tx, { user: asUser(owner) }, s, {
        schemaVersion: "1.0",
        subjectId: s,
        localDate: "2026-12-10",
        timezone: "Asia/Kolkata",
        generatedAt: "2026-12-10T08:30:00Z",
        doses: [{ occurrenceId: `${s}:m`, medicineLabel: "Synthmedol", slotTime: "08:00", status: "taken" }],
        nextFollowUp: { date: "2026-12-20", time: null, facility: null },
        readings: null,
        emergencyCard: null,
      }),
    );

  beforeAll(async () => {
    t = await createTestCtx({ adminEmails: "admin-circle@example.test" });
    for (const [i, w] of ["ownerA", "ownerB", "carer", "admin"].entries()) await signIn(w, i);
    subj.a = await subject("ownerA", "Amma");
    subj.b = await subject("ownerB", "Appa");
    subj.c = await subject("ownerB", "Muthassi");
    linkOf.a = await link("ownerA", subj.a, "carer", ["view_summary"]);
    linkOf.b = await link("ownerB", subj.b, "carer", ["view_adherence"]);
    linkOf.c = await link("ownerB", subj.c, "carer", ["receive_sos"]);
    await publish("ownerA", subj.a);
    await publish("ownerB", subj.b);
    await publish("ownerB", subj.c);
  });
  afterAll(() => t?.close());

  it("lists only linked people with a read scope, filtered per person", async () => {
    const people = await circle("carer");
    expect(people.map((p) => p.subjectId).sort()).toEqual([subj.a, subj.b].sort());
    const a = people.find((p) => p.subjectId === subj.a)!;
    const b = people.find((p) => p.subjectId === subj.b)!;
    expect(a).toMatchObject({ displayName: "Amma", scopes: ["view_summary"], stale: false, sosActive: false });
    expect(a.summary?.doses).toEqual([]);
    expect(a.summary?.nextFollowUp?.date).toBe("2026-12-20");
    expect(b.summary?.doses.map((d) => d.medicineLabel)).toEqual(["Synthmedol"]);
    expect(b.summary?.nextFollowUp).toBeNull();
    expect(b.publishedAt).not.toBeNull();
  });

  it("owners do not see their own subjects as circle people, and strangers see nothing", async () => {
    expect(await circle("ownerA")).toEqual([]);
  });

  it("admins always get an empty circle", async () => {
    expect(await circle("admin")).toEqual([]);
  });

  it("a revoked person disappears immediately", async () => {
    expect((await call("POST", `/links/${linkOf.a}/revoke`, "ownerA")).status).toBe(200);
    expect((await circle("carer")).map((p) => p.subjectId)).toEqual([subj.b]);
  });

  it("writes a circle.view audit row with a count only", async () => {
    const rows = await t.db.select().from(auditLog).where(eq(auditLog.action, "circle.view"));
    const mine = rows.filter((r) => r.actorUserId === uid.carer);
    expect(mine.length).toBeGreaterThanOrEqual(2);
    expect(mine.map((r) => r.meta)).toContainEqual({ count: 1 });
    expect(JSON.stringify(rows.map((r) => r.meta))).not.toContain("Synthmedol");
  });

  it("requires sign-in", async () => {
    expect((await call("GET", "/circle")).status).toBe(401);
  });
});
