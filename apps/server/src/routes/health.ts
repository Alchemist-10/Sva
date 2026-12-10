import { sql } from "drizzle-orm";
import { Hono } from "hono";
import type { AppDeps } from "../deps";
import { AppError } from "../errors";
import type { AppEnv } from "../app";

const DB_TIMEOUT_MS = 2000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const t = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("database ping timed out")), ms);
  });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}

export function healthRoutes(deps: AppDeps): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  r.get("/livez", (c) => c.json({ ok: true }));
  r.get("/health", async (c) => {
    try {
      await withTimeout(deps.db.execute(sql`SELECT 1`), DB_TIMEOUT_MS);
    } catch (cause) {
      throw new AppError("PROVIDER_UNAVAILABLE", "The account service database is not reachable.", { retryable: true, cause });
    }
    return c.json({ ok: true, db: "ready", schemaVersion: "1.0" });
  });
  return r;
}
