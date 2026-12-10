import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, bearer, emailOTP, jwt } from "better-auth/plugins";

// Used only to regenerate the auth tables with the Better Auth CLI and diff them
// against src/schema/auth.ts. The real server config lives in apps/server.
export const auth = betterAuth({
  database: drizzleAdapter({}, { provider: "pg" }),
  plugins: [
    emailOTP({ sendVerificationOTP: async () => {} }),
    bearer(),
    jwt(),
    admin(),
  ],
});
