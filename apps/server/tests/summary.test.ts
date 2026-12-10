import { CirclePerson, SharedSummary, type CareScope } from "@sva/contracts";
import { auditLog, careLinks, consentEvents, newId, sharedSummaries, sosEvents, user } from "@sva/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { z } from "zod";
import type { AuthUser } from "../src/auth/middleware";
import { acceptInvite, createInvite } from "../src/services/care";
import { STALE_MS, filterSummaryByScopes, getLatestSummaryForSubject, upsertSummary } from "../src/services/summary";
import { BASE_URL, ORIGIN, SECRET, createTestCtx, type TestCtx } from "./helpers/auth";

type Summary = z.infer<typeof SharedSummary>;
type Res = { status: number; json(): Promise<unknown> };
const code = async (r: Res) => ((await r.json()) as { error: { code: string } }).error.code;

// Synthetic values chosen to be easy to grep for in logs and audit rows.
const MED = "Synthmedol";
const READING = "131/87";

const sample = (subjectId: string, generatedAt = "2026-12-10T08:30:00Z"): Summary => ({
  schemaVersion: "1.0",
  subjectId,
  localDate: "2026-12-10",
  timezone: "Asia/Kolkata",
  generatedAt,
  doses: [
    { occurrenceId: `${subjectId}:2026-12-10:morning`, medicineLabel: MED, slotTime: "08:00", status: "taken" },
    { occurrenceId: `${subjectId}:2026-12-10:evening`, medicineLabel: MED, slotTime: "20:00", status: "not_reported" },
  ],
  nextFollowUp: { date: "2026-12-20", time: "10:30", facility: "PHC" },
  readings: [{ metric: "blood pressure", value: READING, unit: "mmHg", recordedAt: "2026-12-10T08:00:00Z" }],
  emergencyCard: null,
});

describe("filterSummaryByScopes", () => {
  const s = sample(newId());
  it("view_summary only drops doses", () => {
    const f = filterSummaryByScopes(s, ["view_summary"]);
    expect(f.doses).toEqual([]);
    expect(f.nextFollowUp).toEqual(s.nextFollowUp);
    expect(f.readings).toEqual(s.readings);
  });
  it("view_adherence only keeps doses verbatim and drops the rest", () => {
    const f = filterSummaryByScopes(s, ["view_adherence"]);
    expect(f.doses).toEqual(s.doses);
    expect(f.nextFollowUp).toBeNull();
    expect(f.readings).toBeNull();
    expect(f.emergencyCard).toBeNull();
  });
  it("other scopes alone expose nothing", () => {
    const f = filterSummaryByScopes(s, ["receive_sos"] as CareScope[]);
    expect([f.doses, f.nextFollowUp, f.readings]).toEqual([[], null, null]);
    expect(SharedSummary.parse(f)).toEqual(f);
  });
});

describe.skipIf(!BASE_URL)("shared summary API", () => {
  let t: TestCtx;
  const tok: Record<string, string> = {};
  const uid: Record<string, string> = {};
  let subject = "";
  const linkOf: Record<string, string> = {};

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
  const audits = (action: string) => t.db.select().from(auditLog).where(and(eq(auditLog.action, action), eq(auditLog.subjectId, subject)));

  async function signIn(who: string, i: number): Promise<void> {
    const email = `${who}-sum@example.test`;
    const h = { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": `10.9.0.${i + 1}` };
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

  async function link(who: string, scopes: CareScope[]): Promise<void> {
    const inv = await t.db.transaction((tx) => createInvite(tx, { user: asUser("owner") }, SECRET, { subjectId: subject, scopes }));
    const l = await acceptInvite(t.db, { user: asUser(who) }, SECRET, inv.token);
    linkOf[who] = l.id;
  }

  beforeAll(async () => {
    t = await createTestCtx({ adminEmails: "admin-sum@example.test" });
    for (const [i, w] of ["owner", "sum", "adh", "both", "revoked", "stranger", "admin"].entries()) await signIn(w, i);
    subject = newId();
    expect((await call("PUT", `/subjects/${subject}`, "owner", { displayName: "Amma", synthetic: true })).status).toBe(200);
    await link("sum", ["view_summary"]);
    await link("adh", ["view_adherence"]);
    await link("both", ["view_summary", "view_adherence", "receive_sos"]);
    await link("revoked", ["view_summary", "view_adherence"]);
  });
  afterAll(() => t?.close());

  describe("PUT /subjects/:id/summary", () => {
    it("owner publishes; one row per subject, consent recorded once, audit written", async () => {
      expect((await call("PUT", `/subjects/${subject}/summary`, "owner", { summary: sample(subject) })).status).toBe(204);
      const r = await call("PUT", `/subjects/${subject}/summary`, "owner", { summary: sample(subject, "2026-12-10T09:00:00Z") });
      expect(r.status).toBe(204);
      expect(r.headers.get("cache-control")).toContain("no-store");
      const rows = await t.db.select().from(sharedSummaries).where(eq(sharedSummaries.subjectId, subject));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ kind: "daily", revokedAt: null, createdBy: uid.owner });
      expect((rows[0]!.payload as Summary).generatedAt).toBe("2026-12-10T09:00:00Z");
      const consents = await t.db
        .select()
        .from(consentEvents)
        .where(and(eq(consentEvents.subjectId, subject), eq(consentEvents.purpose, "share_summary")));
      expect(consents).toHaveLength(1);
      expect(consents[0]!.id).toBe(rows[0]!.consentEventId);
      const a = await audits("summary.publish");
      expect(a).toHaveLength(2);
      expect(a.map((x) => x.meta)).toEqual(expect.arrayContaining([
        { consentEventId: consents[0]!.id, consentRecorded: true },
        { consentEventId: consents[0]!.id, consentRecorded: false },
      ]));
    });

    it("caregivers, strangers, admins and signed-out callers cannot publish", async () => {
      for (const who of ["both", "stranger", "admin"]) {
        const r = await call("PUT", `/subjects/${subject}/summary`, who, { summary: sample(subject, "2026-12-10T10:00:00Z") });
        expect([who, r.status, await code(r)]).toEqual([who, 403, "FORBIDDEN"]);
      }
      expect((await call("PUT", `/subjects/${subject}/summary`, undefined, { summary: sample(subject) })).status).toBe(401);
      const [row] = await t.db.select().from(sharedSummaries).where(eq(sharedSummaries.subjectId, subject));
      expect((row!.payload as Summary).generatedAt).toBe("2026-12-10T09:00:00Z");
    });

    it("rejects unknown keys, interpretations, smuggled fields and cross-subject ids", async () => {
      const s = sample(subject);
      const bad: unknown[] = [
        { summary: { ...s, transcript: "synthetic words" } },
        { summary: { ...s, readings: [{ ...s.readings![0], flag: "high" }] } },
        { summary: { ...s, doses: [{ ...s.doses[0], dose: "2 tablets" }] } },
        { summary: { ...s, doses: [{ ...s.doses[0], status: "missed" }] } },
        { summary: s, extra: true },
        null,
      ];
      for (const b of bad) {
        const r = await call("PUT", `/subjects/${subject}/summary`, "owner", b);
        expect(r.status).toBe(400);
        expect(await code(r)).toBe("INVALID_INPUT");
      }
      const other = await call("PUT", `/subjects/${subject}/summary`, "owner", { summary: sample(newId()) });
      expect([other.status, await code(other)]).toEqual([400, "INVALID_INPUT"]);
      const [row] = await t.db.select().from(sharedSummaries).where(eq(sharedSummaries.subjectId, subject));
      expect(Object.keys(row!.payload as object).sort()).toEqual(Object.keys(s).sort());
    });
  });

  describe("GET /subjects/:id/summary", () => {
    const get = async (who: string) => {
      const r = await call("GET", `/subjects/${subject}/summary`, who);
      expect(r.status).toBe(200);
      expect(r.headers.get("cache-control")).toContain("no-store");
      return CirclePerson.parse(await r.json());
    };

    it("owner sees everything", async () => {
      const p = await get("owner");
      expect(p.summary?.doses).toHaveLength(2);
      expect(p.summary?.readings?.[0]?.value).toBe(READING);
      expect(p).toMatchObject({ subjectId: subject, displayName: "Amma", stale: false, sosActive: false });
    });

    it("view_summary only gets no doses", async () => {
      const p = await get("sum");
      expect(p.scopes).toEqual(["view_summary"]);
      expect(p.summary?.doses).toEqual([]);
      expect(p.summary?.nextFollowUp?.date).toBe("2026-12-20");
    });

    it("view_adherence only gets doses verbatim and no follow-up or readings", async () => {
      const p = await get("adh");
      expect(p.summary?.doses.map((d) => d.medicineLabel)).toEqual([MED, MED]);
      expect(p.summary?.nextFollowUp).toBeNull();
      expect(p.summary?.readings).toBeNull();
    });

    it("strangers and admins get NOT_FOUND with a denied audit row", async () => {
      const before = (await t.db.select().from(auditLog).where(eq(auditLog.action, "summary.view_denied"))).length;
      for (const who of ["stranger", "admin"]) {
        const r = await call("GET", `/subjects/${subject}/summary`, who);
        expect([who, r.status, await code(r)]).toEqual([who, 404, "NOT_FOUND"]);
      }
      const after = await t.db.select().from(auditLog).where(eq(auditLog.action, "summary.view_denied"));
      expect(after.length - before).toBe(2);
      expect(after.at(-1)?.meta).toEqual({ reason: "NOT_FOUND" });
    });

    it("a revoked link loses access immediately", async () => {
      expect((await call("GET", `/subjects/${subject}/summary`, "revoked")).status).toBe(200);
      expect((await call("POST", `/links/${linkOf.revoked}/revoke`, "owner")).status).toBe(200);
      const r = await call("GET", `/subjects/${subject}/summary`, "revoked");
      expect([r.status, await code(r)]).toEqual([404, "NOT_FOUND"]);
    });

    it("scope changes apply on the next read", async () => {
      expect((await call("PATCH", `/links/${linkOf.adh}`, "owner", { scopes: ["receive_sos"] })).status).toBe(200);
      const r = await call("GET", `/subjects/${subject}/summary`, "adh");
      expect(r.status).toBe(404);
      expect((await call("PATCH", `/links/${linkOf.adh}`, "owner", { scopes: ["view_adherence"] })).status).toBe(200);
    });

    it("every successful read writes a summary.view audit row", async () => {
      const mine = async () => (await audits("summary.view")).filter((x) => x.actorUserId === uid.both);
      const before = (await mine()).length;
      await get("both");
      const rows = await mine();
      expect(rows.length - before).toBe(1);
      expect(rows.every((x) => x.outcome === "ok" && x.resourceType === "shared_summary")).toBe(true);
      expect(rows.map((x) => x.meta)).toContainEqual({ found: true, stale: false });
    });

    it("flags a summary published over 24 hours ago as stale", async () => {
      const old = new Date(Date.now() - STALE_MS - 60_000);
      await t.db.transaction((tx) => upsertSummary(tx, { user: asUser("owner") }, subject, sample(subject), old));
      expect((await get("both")).stale).toBe(true);
      await t.db.transaction((tx) => upsertSummary(tx, { user: asUser("owner") }, subject, sample(subject)));
      expect((await get("both")).stale).toBe(false);
    });

    it("expired and revoked summaries are not served", async () => {
      await t.db.update(sharedSummaries).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(sharedSummaries.subjectId, subject));
      expect((await get("both")).summary).toBeNull();
      expect(await getLatestSummaryForSubject(t.db, subject)).toBeNull();
      await t.db.transaction((tx) => upsertSummary(tx, { user: asUser("owner") }, subject, sample(subject)));
      await t.db.update(sharedSummaries).set({ revokedAt: new Date() }).where(eq(sharedSummaries.subjectId, subject));
      expect((await get("both")).summary).toBeNull();
      await t.db.transaction((tx) => upsertSummary(tx, { user: asUser("owner") }, subject, sample(subject)));
      expect((await getLatestSummaryForSubject(t.db, subject))?.payload.doses).toHaveLength(2);
    });

    it("shows an active SOS only to readers holding receive_sos", async () => {
      await t.db.insert(sosEvents).values({ subjectId: subject, clientEventId: newId(), triggeredBy: uid.owner!, status: "pending", sendAfter: new Date() });
      expect((await get("both")).sosActive).toBe(true);
      expect((await get("sum")).sosActive).toBe(false);
      await t.db.update(sosEvents).set({ status: "cancelled" }).where(eq(sosEvents.subjectId, subject));
      expect((await get("both")).sosActive).toBe(false);
    });

    it("never writes medicine names or readings to logs or audit meta", async () => {
      const all = JSON.stringify(await t.db.select({ m: auditLog.meta }).from(auditLog));
      for (const s of [MED, READING]) {
        expect(all).not.toContain(s);
        expect(t.logs.join("\n")).not.toContain(s);
      }
    });

    it("rejects signed-out and malformed ids", async () => {
      expect((await call("GET", `/subjects/${subject}/summary`)).status).toBe(401);
      expect((await call("GET", `/subjects/not-a-uuid/summary`, "owner")).status).toBe(404);
    });
  });

  it("care link rows are untouched by summary calls", async () => {
    const rows = await t.db.select().from(careLinks).where(eq(careLinks.subjectId, subject));
    expect(rows.map((r) => r.status).sort()).toEqual(["active", "active", "active", "revoked"]);
  });
});
