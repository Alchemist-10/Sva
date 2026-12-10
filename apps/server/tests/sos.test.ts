import type { CareScope } from "@sva/contracts";
import { auditLog, careLinks, newId, notificationOutbox, pushSubscriptions, sosEvents, telegramLinks, user } from "@sva/db";
import { and, eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/middleware";
import { registerChannel } from "../src/notify/channels";
import { runOnce } from "../src/notify/worker";
import { sosLimiter } from "../src/routes/sos";
import { acceptInvite, createInvite } from "../src/services/care";
import { SOS_WINDOW_MS, cancelSos, coarse, createSos, windowEnd, type SosReq } from "../src/services/sos";
import { BASE_URL, ORIGIN, SECRET, createTestCtx, type TestCtx } from "./helpers/auth";
import { fakeChannel } from "./helpers/notify";

type Res = { status: number; json(): Promise<unknown> };
const code = async (r: Res) => ((await r.json()) as { error: { code: string } }).error.code;

describe("sos pure helpers", () => {
  it("window is 5 s from server receipt", () => {
    const t = new Date("2026-12-10T10:00:00Z");
    expect(windowEnd(t).getTime() - t.getTime()).toBe(SOS_WINDOW_MS);
  });
  it("location is coarsened", () => {
    expect(coarse(9.591234)).toBe("9.59");
    expect(coarse(-76.52)).toBe("-76.52");
  });
  it("limits 5 per subject per hour", () => {
    let t = 0;
    const l = sosLimiter(() => t);
    for (let i = 0; i < 5; i++) l("s1", `u${i}`);
    expect(() => l("s1", "u9")).toThrow(/Too many/);
    t = 60 * 60_000;
    expect(() => l("s1", "u9")).not.toThrow();
  });
  it("limits 20 per account per day", () => {
    const l = sosLimiter(() => 0);
    for (let i = 0; i < 20; i++) l(`s${i}`, "u");
    expect(() => l("sx", "u")).toThrow(/Too many/);
  });
});

describe.skipIf(!BASE_URL)("SOS API", () => {
  let t: TestCtx;
  const tok: Record<string, string> = {};
  const uid: Record<string, string> = {};
  let subject = "";
  let empty = "";
  const WHO = ["owner", "push", "tg", "nosos", "revoked", "nochan", "stranger", "admin", "lonely"];

  const call = (method: string, path: string, who?: string, body?: unknown) =>
    t.app.request(`/api/v1${path}`, {
      method,
      headers: {
        ...(who ? { authorization: `Bearer ${tok[who]}` } : {}),
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  const asUser = (who: string): AuthUser => ({ id: uid[who]!, email: "x@example.test", name: null, role: "user", locale: null, timezone: null });
  const req = (now: Date, location: SosReq["location"] = null): SosReq => ({ clientEventId: newId(), triggeredAt: now.toISOString(), location, locale: "en-IN" });
  const rowsOf = (sosId: string) => t.db.select().from(notificationOutbox).where(like(notificationOutbox.dedupeKey, `sos:${sosId}:%`));

  async function signIn(who: string, i: number): Promise<void> {
    const email = `${who}-sos@example.test`;
    const h = { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": `10.8.0.${i + 1}` };
    const n = t.sent.length;
    const s = await t.app.request("/api/auth/email-otp/send-verification-otp", { method: "POST", headers: h, body: JSON.stringify({ email, type: "sign-in" }) });
    expect(s.status).toBe(200);
    await new Promise((r) => setTimeout(r, 0));
    const otp = t.sent.slice(n).find((m) => m.email === email)!.code;
    const res = await t.app.request("/api/auth/sign-in/email-otp", { method: "POST", headers: h, body: JSON.stringify({ email, otp }) });
    expect(res.status).toBe(200);
    tok[who] = res.headers.get("set-auth-token")!;
    const [u] = await t.db.select().from(user).where(eq(user.email, email));
    uid[who] = u!.id;
  }
  async function link(who: string, scopes: CareScope[]): Promise<string> {
    const inv = await t.db.transaction((tx) => createInvite(tx, { user: asUser("owner") }, SECRET, { subjectId: subject, scopes }));
    return (await acceptInvite(t.db, { user: asUser(who) }, SECRET, inv.token)).id;
  }
  const addPush = (who: string) =>
    t.db.insert(pushSubscriptions).values({ userId: uid[who]!, endpoint: `https://push.example.test/${newId()}`, p256dh: "k", auth: "a", platform: "android" });

  beforeAll(async () => {
    t = await createTestCtx({ adminEmails: "admin-sos@example.test" });
    for (const [i, w] of WHO.entries()) await signIn(w, i);
    subject = newId();
    empty = newId();
    expect((await call("PUT", `/subjects/${subject}`, "owner", { displayName: "Amma", synthetic: true })).status).toBe(200);
    expect((await call("PUT", `/subjects/${empty}`, "lonely", { displayName: "Appa", synthetic: true })).status).toBe(200);
    await link("push", ["receive_sos"]);
    await link("tg", ["receive_sos", "view_summary"]);
    await link("nosos", ["view_summary"]);
    const rl = await link("revoked", ["receive_sos"]);
    await link("nochan", ["receive_sos"]);
    await t.db.update(careLinks).set({ status: "revoked", revokedAt: new Date() }).where(eq(careLinks.id, rl));
    for (const w of ["push", "nosos", "revoked"]) await addPush(w);
    await t.db.insert(telegramLinks).values({ userId: uid.tg!, telegramUserId: 1001n, chatId: 2001n });
  });
  afterAll(() => t?.close());

  it("(a,f) owner trigger fans out only to receive_sos caregivers with a channel, held 5 s at priority 0", async () => {
    const now = new Date();
    const r = await t.db.transaction((tx) => createSos(tx, { user: asUser("owner") }, subject, req(now, { lat: 9.591234, lng: 76.522345 }), now));
    expect(r).toMatchObject({ status: "pending", recipientCount: 2, replayed: false });
    const [ev] = await t.db.select().from(sosEvents).where(eq(sosEvents.id, r.sosId));
    expect(ev).toMatchObject({ approxLat: "9.59", approxLng: "76.52", status: "pending" });
    const rows = await rowsOf(r.sosId);
    expect(rows.map((x) => [x.recipientUserId, x.channel]).sort()).toEqual([[uid.push, "push"], [uid.tg, "telegram"]].sort());
    for (const x of rows) {
      expect(x.priority).toBe(0);
      expect(x.nextAttemptAt.getTime()).toBe(now.getTime() + 5000);
      expect(x.params).toEqual({ sosId: r.sosId, subjectId: subject });
      expect(x.dedupeKey).toBe(`sos:${r.sosId}:${x.recipientUserId}:${x.channel}`);
    }
    const [a] = await t.db.select().from(auditLog).where(and(eq(auditLog.action, "sos.create"), eq(auditLog.resourceId, r.sosId)));
    expect(a!.meta).toEqual({ recipients: 2, outboxRows: 2, withLocation: true });
    expect(JSON.stringify(a)).not.toContain("9.59");
  });

  it("(b) cancel inside the window sends nothing, even after the window passes", async () => {
    const now = new Date();
    const p = fakeChannel("push");
    const g = fakeChannel("telegram");
    const off = [registerChannel(p.sender), registerChannel(g.sender)];
    try {
      const r = await t.db.transaction((tx) => createSos(tx, { user: asUser("owner") }, subject, req(now), now));
      const c = await t.db.transaction((tx) => cancelSos(tx, { user: asUser("owner") }, r.sosId, new Date(now.getTime() + 4000)));
      expect(c).toEqual({ sosId: r.sosId, status: "cancelled", cancelled: true });
      const res = await runOnce({ db: t.db, logger: { info() {}, warn() {}, error() {}, debug() {} } as never, now: () => new Date(now.getTime() + 6000), batch: 100 });
      expect(res.sent).toBe(0);
      expect(p.sent.length + g.sent.length).toBe(0);
      expect((await rowsOf(r.sosId)).every((x) => x.status === "cancelled")).toBe(true);
      const again = await t.db.transaction((tx) => cancelSos(tx, { user: asUser("owner") }, r.sosId, new Date(now.getTime() + 7000)));
      expect(again).toEqual({ sosId: r.sosId, status: "cancelled", cancelled: true });
      expect(await t.db.select().from(auditLog).where(and(eq(auditLog.action, "sos.cancel"), eq(auditLog.resourceId, r.sosId)))).toHaveLength(1);
    } finally {
      off.forEach((f) => f());
    }
  });

  it("(c) cancel after delivery is too_late and enqueues one follow-up per delivered row", async () => {
    const now = new Date();
    const r = await t.db.transaction((tx) => createSos(tx, { user: asUser("owner") }, subject, req(now), now));
    await t.db.update(notificationOutbox).set({ status: "sent", sentAt: now }).where(like(notificationOutbox.dedupeKey, `sos:${r.sosId}:%`));
    const c = await t.db.transaction((tx) => cancelSos(tx, { user: asUser("owner") }, r.sosId, new Date(now.getTime() + 6000)));
    expect(c).toEqual({ sosId: r.sosId, status: "sent", cancelled: false });
    const f = await t.db.select().from(notificationOutbox).where(like(notificationOutbox.dedupeKey, `soscancel:${r.sosId}:%`));
    expect(f).toHaveLength(2);
    await t.db.transaction((tx) => cancelSos(tx, { user: asUser("owner") }, r.sosId, new Date(now.getTime() + 7000)));
    expect(await t.db.select().from(notificationOutbox).where(like(notificationOutbox.dedupeKey, `soscancel:${r.sosId}:%`))).toHaveLength(2);
  });

  it("(d) replay with the same clientEventId returns the same sosId and adds no rows", async () => {
    const body = { clientEventId: newId(), triggeredAt: new Date().toISOString(), location: null, locale: "en-IN" };
    const a = await call("POST", `/subjects/${subject}/sos`, "owner", body);
    expect(a.status).toBe(201);
    expect(a.headers.get("cache-control")).toContain("no-store");
    const ja = (await a.json()) as { sosId: string; sendAfter: string; recipientCount: number };
    expect(Date.parse(ja.sendAfter) - Date.now()).toBeGreaterThan(3000);
    const b = await call("POST", `/subjects/${subject}/sos`, "owner", body);
    expect(b.status).toBe(200);
    expect(((await b.json()) as { sosId: string }).sosId).toBe(ja.sosId);
    expect(await t.db.select().from(sosEvents).where(eq(sosEvents.clientEventId, body.clientEventId))).toHaveLength(1);
    expect(await rowsOf(ja.sosId)).toHaveLength(2);
    const c = await call("POST", `/sos/${ja.sosId}/cancel`, "owner");
    expect(c.status).toBe(200);
    expect(await c.json()).toEqual({ sosId: ja.sosId, status: "cancelled", cancelled: true });
  });

  it("(e) authorization: caregiver 403, stranger and admin 404, signed out 401", async () => {
    const body = () => ({ clientEventId: newId(), triggeredAt: new Date().toISOString(), location: null, locale: "en-IN" });
    const cg = await call("POST", `/subjects/${subject}/sos`, "push", body());
    expect([cg.status, await code(cg)]).toEqual([403, "FORBIDDEN"]);
    for (const w of ["stranger", "admin"]) {
      const r = await call("POST", `/subjects/${subject}/sos`, w, body());
      expect([w, r.status, await code(r)]).toEqual([w, 404, "NOT_FOUND"]);
    }
    expect((await call("POST", `/subjects/${newId()}/sos`, "stranger", body())).status).toBe(404);
    expect((await call("POST", `/subjects/${subject}/sos`, undefined, body())).status).toBe(401);
    const own = await t.db.transaction((tx) => createSos(tx, { user: asUser("owner") }, subject, req(new Date()), new Date()));
    expect((await call("POST", `/sos/${own.sosId}/cancel`, "push")).status).toBe(403);
    expect((await call("POST", `/sos/${own.sosId}/cancel`, "stranger")).status).toBe(404);
    expect((await call("POST", `/sos/${own.sosId}/cancel`, "admin")).status).toBe(404);
    expect((await call("POST", `/sos/${own.sosId}/cancel`)).status).toBe(401);
    const [ev] = await t.db.select().from(sosEvents).where(eq(sosEvents.id, own.sosId));
    expect(ev!.status).toBe("pending");
  });

  it("(g) zero recipients still records the event and an audit row", async () => {
    const r = await call("POST", `/subjects/${empty}/sos`, "lonely", { clientEventId: newId(), triggeredAt: new Date().toISOString(), location: null, locale: "ml-IN" });
    expect(r.status).toBe(201);
    const j = (await r.json()) as { sosId: string; recipientCount: number };
    expect(j.recipientCount).toBe(0);
    expect(await t.db.select().from(sosEvents).where(eq(sosEvents.id, j.sosId))).toHaveLength(1);
    expect(await t.db.select().from(auditLog).where(and(eq(auditLog.action, "sos.create"), eq(auditLog.resourceId, j.sosId)))).toHaveLength(1);
  });

  it("(h) bad bodies are 422 envelopes and coordinates never reach the log", async () => {
    const ok = { clientEventId: newId(), triggeredAt: new Date().toISOString(), locale: "en-IN" };
    const bad = [
      { ...ok, location: { lat: 91, lng: 0 } },
      { ...ok, location: { lat: 0, lng: 181 } },
      { ...ok, location: null, extra: 1 },
      { ...ok, location: null, triggeredAt: new Date(Date.now() - 21 * 60_000).toISOString() },
      { ...ok, location: null, triggeredAt: new Date(Date.now() + 3 * 60_000).toISOString() },
    ];
    for (const b of bad) {
      const r = await call("POST", `/subjects/${subject}/sos`, "owner", b);
      expect(r.status).toBe(422);
      const j = (await r.json()) as { error: { code: string }; requestId: string };
      expect(j.error.code).toBe("INVALID_INPUT");
      expect(j.requestId).toBeTruthy();
    }
    const raw = await t.app.request(`/api/v1/subjects/${subject}/sos`, { method: "POST", headers: { authorization: `Bearer ${tok.owner}`, "content-type": "application/json" }, body: "{not json" });
    expect(raw.status).toBe(422);
    await call("POST", `/subjects/${subject}/sos`, "owner", { ...ok, clientEventId: newId(), location: { lat: 12.345678, lng: 77.654321 } });
    expect(t.logs.join("\n")).not.toMatch(/12\.34|77\.65/);
  });

  it("rate limit returns RATE_LIMITED after 5 per subject per hour", async () => {
    let last = 0;
    for (let i = 0; i < 6; i++) {
      const r = await call("POST", `/subjects/${empty}/sos`, "lonely", { clientEventId: newId(), triggeredAt: new Date().toISOString(), location: null, locale: "en-IN" });
      last = r.status;
      if (r.status === 429) {
        expect(await code(r)).toBe("RATE_LIMITED");
        break;
      }
    }
    expect(last).toBe(429);
  });
});
