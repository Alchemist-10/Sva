import type { Auth } from "./auth/betterAuth";
import type { AppDb } from "./db";
import type { Logger } from "./log";

export interface AppDeps {
  db: AppDb;
  logger: Logger;
  // Absent in tests that do not exercise sign-in; every request is then signed out.
  auth?: Auth;
  // HMAC key for ipHash in audit rows and rate-limit keys.
  secret?: string;
}
