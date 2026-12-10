import type { CareScope } from "@sva/contracts";
import { auditLog, emergencyCards, newId, user } from "@sva/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/middleware";
import { acceptInvite, createInvite } from "../src/services/care";
import { BASE_URL, ORIGIN, SECRET, createTestCtx, type TestCtx } from "./helpers/auth";

const SENTINEL = "Zorblax sentinel note";
const card = (over: Record<string, unknown> = {}) => ({
  schemaVersion: "1.0",
  name: "Amma",
  birthYear: 1950,
  bloodGroup: "O+",
  allergies: ["Synthallergen"],
  conditions: ["Synthcondition"],
  medicines: ["Synthmedol"],
  contacts: [{ name: "Ravi", relationship: "son", phone: "+919000000001" }],
  preferredHospital: "Test PHC",
  notes: SENTINEL,
  ...over,
});

describe.skipIf(!BASE_URL)("PUT /subjects/:id/emergency-card", () => {
  let t: TestCtx;
  const tok: Record<string, string> = {};
  const uid: Record<string, string> = {};
  let subject = "";

  const put = (who: string | undefined, body: unknown, raw?: string) =>
    t.app.request(`/api/v1/subjects/${subject}/emergency-card`, {
      method: "PUT",
      headers: { ...(who ? { authorization: `Bearer ${tok[who]}` } : {}), "content-type": "application/json" },
      body: raw ?? JSON.stringify(body),
    });
  const asUser = (who: string): AuthUser => ({ id: uid[who]!, email: "x@example.test", name: null, role: "user", locale: null, timezone: null });

  async function signIn(who: string, i: number): Promise<void> {
    const email = `${who}-card@example.test`;
    const h = { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": `10.7.0.${i + 1}` };
    const n = t.sent.length;
    await t.app.request("/api/auth/email-otp/send-verification-otp", { method: "POST", headers: h, body: JSON.stringify({ email, type: "sign-in" }) });
    await new Promise((r) => setTimeout(r, 0));
    const otp = t.sent.slice(n).find((m) => m.email === email)!.code;
    const res = await t.app.request("/api/auth/sign-in/email-otp", { method: "POST", headers: h, body: JSON.stringify({ email, otp }) });
    tok[who] = res.headers.get("set-auth-token")!;
    const [u] = await t.db.select().from(user).where(eq(user.email, email));
    uid[who] = u!.id;
  }
  async function link(who: string, scopes: CareScope[]): Promise<void> {
    const inv = await t.db.transaction((tx) => createInvite(tx, { user: asUser("owner") }, SECRET, { subjectId: subject, scopes }));
    await acceptInvite(t.db, { user: asUser(who) }, SECRET, inv.token);
  }

  beforeAll(async () => {
    t = await createTestCtx({ adminEmails: "admin-card@example.test" });
    for (const [i, w] of ["owner", "editor", "viewer", "stranger", "admin"].entries()) await signIn(w, i);
    subject = newId();
    await t.app.request(`/api/v1/subjects/${subject}`, {
      method: "PUT",
      headers: { authorization: `Bearer ${tok.owner}`, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "Amma", synthetic: true }),
    });
    await link("editor", ["edit_emergency_card"]);
    await link("viewer", ["view_summary"]);
  });
  afterAll(() => t?.close());

  it("owner saves; audit lists changed field names only; no card text in logs or audit", async () => {
    const r = await put("owner", card());
    expect(r.status).toBe(204);
    expect(r.headers.get("cache-control")).toContain("no-store");
    const [row] = await t.db.select().from(emergencyCards).where(eq(emergencyCards.subjectId, subject));
    expect((row!.fields as { notes: string }).notes).toBe(SENTINEL);
    expect((await put("editor", card({ notes: null, bloodGroup: "A+" }))).status).toBe(204);
    const a = await t.db.select().from(auditLog).where(and(eq(auditLog.action, "emergency_card.update"), eq(auditLog.subjectId, subject)));
    expect(a).toHaveLength(2);
    expect(a.map((x) => x.meta)).toContainEqual({ created: false, fields: ["bloodGroup", "notes"] });
    expect(a.find((x) => x.actorUserId === uid.editor)).toBeTruthy();
    const dump = JSON.stringify(a) + t.logs.join("\n");
    for (const s of ["Zorblax", "Synthallergen", "Synthcondition", "Synthmedol", "+919000000001"]) expect(dump).not.toContain(s);
  });

  it("denies caregivers without the scope (403), strangers and admins (404), signed out (401)", async () => {
    expect((await put("viewer", card())).status).toBe(403);
    expect((await put("stranger", card())).status).toBe(404);
    expect((await put("admin", card())).status).toBe(404);
    expect((await put(undefined, card())).status).toBe(401);
  });

  it("rejects unknown keys, bad shapes and oversized bodies with an envelope", async () => {
    for (const b of [card({ diagnosis: "x" }), card({ schemaVersion: "2.0" }), { ...card(), name: undefined }]) {
      const r = await put("owner", b);
      expect(r.status).toBe(400);
      expect(((await r.json()) as { error: { code: string } }).error.code).toBe("INVALID_INPUT");
    }
    expect((await put("owner", null, "{bad")).status).toBe(400);
    const big = await put("owner", null, JSON.stringify(card()).padEnd(5000, " "));
    expect(big.status).toBe(413);
  });
});
