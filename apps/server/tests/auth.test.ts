import { MeResponse } from "@sva/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE_URL, ORIGIN, bearer, createTestCtx, signInTestUser, type TestCtx } from "./helpers/auth";

const post = (body: unknown) => ({
  method: "POST",
  headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "198.51.100.9" },
  body: JSON.stringify(body),
});

describe.skipIf(!BASE_URL)("email OTP sign-in", () => {
  let t: TestCtx;
  beforeAll(async () => {
    t = await createTestCtx();
  });
  afterAll(() => t?.close());

  it("sends a 6-digit code, verifies it and returns a bearer token", async () => {
    const email = "tester-otp@example.test";
    const token = await signInTestUser(t, email);
    expect(t.sent.at(-1)?.code).toMatch(/^[0-9]{6}$/);
    const me = await t.app.request("/api/v1/me", bearer(token));
    expect(me.status).toBe(200);
    const body = MeResponse.parse(await me.json());
    expect(body).toMatchObject({ email, emailVerified: true, role: "user" });
    expect(body.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  });

  it("rejects a wrong code", async () => {
    const email = "tester-wrong@example.test";
    await t.app.request("/api/auth/email-otp/send-verification-otp", post({ email, type: "sign-in" }));
    const code = t.sent.filter((s) => s.email === email).at(-1)!.code;
    const wrong = code === "000000" ? "111111" : "000000";
    const res = await t.app.request("/api/auth/sign-in/email-otp", post({ email, otp: wrong }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.headers.get("set-auth-token")).toBeNull();
  });

  it("serves an EdDSA JWKS", async () => {
    await signInTestUser(t, "tester-jwks@example.test");
    const token = await signInTestUser(t, "tester-jwks@example.test");
    await t.app.request("/api/auth/token", bearer(token));
    const res = await t.app.request("/api/auth/jwks");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const { keys } = (await res.json()) as { keys: { kty: string; crv?: string; alg?: string; d?: string }[] };
    expect(keys.length).toBeGreaterThan(0);
    expect(keys[0]).toMatchObject({ kty: "OKP", crv: "Ed25519", alg: "EdDSA" });
    expect(keys[0]?.d).toBeUndefined();
  });

  it("limits code requests to 5 per 15 minutes per client", async () => {
    const body = post({ email: "tester-limit@example.test", type: "sign-in" });
    // A client address no other test uses, so earlier requests do not count.
    body.headers["x-forwarded-for"] = "203.0.113.50";
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await t.app.request("/api/auth/email-otp/send-verification-otp", body)).status);
    expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it("never logs codes or emails", () => {
    const all = t.logs.join("\n");
    for (const s of t.sent) {
      expect(all).not.toContain(s.code);
      expect(all).not.toContain(s.email);
    }
  });
});

describe("mailer selection", () => {
  const base = { DATABASE_URL: "postgres://a/b", BETTER_AUTH_SECRET: "s".repeat(32) };
  const quiet = { debug() {}, info() {}, warn() {}, error() {} };

  it("refuses production without SMTP", async () => {
    const { loadEnv } = await import("../src/env");
    expect(() => loadEnv({ ...base, NODE_ENV: "production" }, () => {})).toThrow(/SMTP_URL/);
  });

  it("never picks the console mailer in test or production", async () => {
    const { loadEnv } = await import("../src/env");
    const { selectMailer } = await import("../src/mail/mailer");
    expect(() => selectMailer(loadEnv({ ...base, NODE_ENV: "test" }), quiet)).toThrow(/No mailer/);
    const prod = loadEnv({ ...base, NODE_ENV: "production", SMTP_URL: "smtp://mail.example.test:587", MAIL_FROM: "Sva <no-reply@example.test>" });
    expect(selectMailer(prod, quiet)).toBeDefined();
  });
});
