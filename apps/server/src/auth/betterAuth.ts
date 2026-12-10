import { account, jwks, newId, session, user, verification, type Db } from "@sva/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, bearer, emailOTP, jwt } from "better-auth/plugins";
import { adminEmails, type ServerEnv } from "../env";
import type { Logger } from "../log";
import type { Mailer } from "../mail/mailer";
import { seedAdmins } from "../seed";

const OTP_SECONDS = 600;

export function createAuth(db: Db, env: ServerEnv, mailer: Mailer, logger: Logger) {
  const admins = adminEmails(env);
  return betterAuth({
    appName: "Sva",
    baseURL: env.APP_ORIGIN,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.APP_ORIGIN],
    database: drizzleAdapter(db, { provider: "pg", schema: { user, session, account, verification, jwks } }),
    advanced: { database: { generateId: () => newId() } },
    // Sva's own limiter guards the OTP routes (routes/auth.ts).
    rateLimit: { enabled: false },
    // Better Auth messages can include emails; keep only that something happened.
    logger: {
      log: (level) => {
        if (level === "error" || level === "warn") logger.warn("better-auth reported an issue", { meta: { level } });
      },
    },
    emailAndPassword: { enabled: false },
    user: {
      additionalFields: {
        locale: { type: "string", required: false, input: false },
        timezone: { type: "string", required: false, input: false },
        phone: { type: "string", required: false, input: false },
        deletedAt: { type: "date", required: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Admin is granted only to a listed email that has just proved ownership.
          after: async (s) => {
            if (admins.length > 0) await seedAdmins(db, admins, { onlyUserId: s.userId });
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: OTP_SECONDS,
        storeOTP: "hashed",
        allowedAttempts: 3,
        sendVerificationOTP: async ({ email, otp }) => {
          // Not awaited: response time must not reveal whether delivery worked.
          void mailer.sendOtp(email, otp, "en-IN").catch(() => logger.error("sign-in code delivery failed"));
        },
      }),
      bearer(),
      jwt(),
      admin({ defaultRole: "user", adminRoles: ["admin"] }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
