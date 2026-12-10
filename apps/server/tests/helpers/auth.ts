import { createDb, migrate, newId, user, type Db } from "@sva/db";
import pg from "pg";
import { createApp } from "../../src/app";
import { createAuth } from "../../src/auth/betterAuth";
import { loadEnv } from "../../src/env";
import { createLogger } from "../../src/log";
import type { Mailer } from "../../src/mail/mailer";

export const BASE_URL = process.env.DATABASE_URL;
export const ORIGIN = "http://localhost:3000";
export const SECRET = "test-secret-".padEnd(48, "x");

export interface Sent {
  email: string;
  code: string;
}

export interface TestCtx {
  db: Db;
  app: ReturnType<typeof createApp>;
  sent: Sent[];
  logs: string[];
  dbName: string;
  close(): Promise<void>;
}

// Throwaway database per test file, migrated with @sva/db, and an app wired with a
// fake mailer that captures codes instead of printing them.
export async function createTestCtx(opts: { adminEmails?: string } = {}): Promise<TestCtx> {
  if (!BASE_URL) throw new Error("DATABASE_URL is not set");
  const dbName = `sva_srv_${newId().replace(/-/g, "")}`;
  const admin = new pg.Client({ connectionString: BASE_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${dbName}"`);
  await admin.end();
  const u = new URL(BASE_URL);
  u.pathname = `/${dbName}`;
  await migrate(u.toString());
  const handle = createDb(u.toString(), { max: 4 });
  const env = loadEnv({
    NODE_ENV: "test",
    DATABASE_URL: u.toString(),
    BETTER_AUTH_SECRET: SECRET,
    APP_ORIGIN: ORIGIN,
    SVA_ADMIN_EMAILS: opts.adminEmails ?? "",
  });
  const sent: Sent[] = [];
  const logs: string[] = [];
  const mailer: Mailer = {
    async sendOtp(email, code) {
      sent.push({ email, code });
    },
  };
  const logger = createLogger((l) => logs.push(l), "debug");
  const auth = createAuth(handle.db, env, mailer, logger);
  const app = createApp({ db: handle.db, logger, auth, secret: SECRET });
  return {
    db: handle.db,
    app,
    sent,
    logs,
    dbName,
    async close() {
      await handle.close();
      const a = new pg.Client({ connectionString: BASE_URL });
      await a.connect();
      await a.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
      await a.end();
    },
  };
}

export async function createTestUser(
  db: Db,
  o: { email?: string; role?: "user" | "admin"; verified?: boolean; banned?: boolean } = {},
): Promise<string> {
  const id = newId();
  await db.insert(user).values({
    id,
    name: "Test",
    email: o.email ?? `${id}@example.test`,
    emailVerified: o.verified ?? true,
    role: o.role ?? "user",
    banned: o.banned ?? false,
  });
  return id;
}

const json = (body: unknown) => ({
  method: "POST",
  headers: { "content-type": "application/json", origin: ORIGIN },
  body: JSON.stringify(body),
});

// Full email OTP flow over HTTP; returns the bearer token.
export async function signInTestUser(ctx: TestCtx, email: string): Promise<string> {
  const before = ctx.sent.length;
  const send = await ctx.app.request("/api/auth/email-otp/send-verification-otp", json({ email, type: "sign-in" }));
  if (send.status !== 200) throw new Error(`send otp failed: ${send.status} ${await send.text()}`);
  await new Promise((r) => setTimeout(r, 0));
  const mail = ctx.sent.slice(before).find((s) => s.email === email);
  if (!mail) throw new Error("no code captured");
  const res = await ctx.app.request("/api/auth/sign-in/email-otp", json({ email, otp: mail.code }));
  if (res.status !== 200) throw new Error(`sign in failed: ${res.status} ${await res.text()}`);
  const token = res.headers.get("set-auth-token");
  if (!token) throw new Error("no bearer token");
  return token;
}

export const bearer = (token: string) => ({ headers: { authorization: `Bearer ${token}` } });
