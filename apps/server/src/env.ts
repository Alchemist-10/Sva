import { randomBytes } from "node:crypto";
import { z } from "zod";

const Raw = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().min(1).default("0.0.0.0"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().min(1),
  SVA_KEYLESS_DEV: z.enum(["true", "false"]).default("false"),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  SVA_DOMAIN: z.string().min(1).default("localhost"),
  APP_ORIGIN: z.url().default("http://localhost:3000"),
  API_INTERNAL_URL: z.url().default("http://api:8000"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export type ServerEnv = Omit<z.infer<typeof Raw>, "SVA_KEYLESS_DEV" | "BETTER_AUTH_SECRET"> & {
  SVA_KEYLESS_DEV: boolean;
  BETTER_AUTH_SECRET: string;
};

export const ServerEnv = Raw.superRefine((e, ctx) => {
  const keyless = e.SVA_KEYLESS_DEV === "true";
  if (keyless && e.SVA_DOMAIN !== "localhost") {
    ctx.addIssue({ code: "custom", path: ["SVA_KEYLESS_DEV"], message: "SVA_KEYLESS_DEV is only allowed when SVA_DOMAIN is localhost" });
  }
  if (!keyless && !e.BETTER_AUTH_SECRET) {
    ctx.addIssue({ code: "custom", path: ["BETTER_AUTH_SECRET"], message: "BETTER_AUTH_SECRET is required (at least 32 characters)" });
  }
});

type Warn = (msg: string) => void;

export function loadEnv(raw: Record<string, string | undefined> = process.env, warn: Warn = console.warn): ServerEnv {
  const r = ServerEnv.safeParse(raw);
  if (!r.success) {
    const keys = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment: ${keys}`);
  }
  const e = r.data;
  let secret = e.BETTER_AUTH_SECRET;
  if (!secret) {
    // Keyless local Compose must boot without a .env; sessions do not survive a restart.
    secret = randomBytes(32).toString("base64url");
    warn("SVA_KEYLESS_DEV: using an ephemeral BETTER_AUTH_SECRET; sessions end on restart");
  }
  return { ...e, SVA_KEYLESS_DEV: e.SVA_KEYLESS_DEV === "true", BETTER_AUTH_SECRET: secret };
}

let cached: ServerEnv | undefined;

export function getEnv(): ServerEnv {
  cached ??= loadEnv();
  return cached;
}
