import { user as userTable, type Db } from "@sva/db";
import { eq } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../app";
import { AppError } from "../errors";
import type { Auth } from "./betterAuth";

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: "user" | "admin";
  locale: string | null;
  timezone: string | null;
}

// Resolves the bearer session, then re-reads the user row so a ban or erasure takes
// effect on the next request even while the session row still exists.
export function attachAuth(auth: Auth | undefined, db: Db): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set("user", null);
    if (auth && c.req.header("authorization")) {
      const s = await auth.api.getSession({ headers: c.req.raw.headers });
      if (s) {
        const [u] = await db.select().from(userTable).where(eq(userTable.id, s.user.id)).limit(1);
        const now = Date.now();
        const banned = u?.banned === true && (!u.banExpires || u.banExpires.getTime() > now);
        if (u && !banned && u.deletedAt === null) {
          c.set("user", {
            id: u.id,
            email: u.email,
            name: u.name || null,
            role: u.role === "admin" ? "admin" : "user",
            locale: u.locale,
            timezone: u.timezone,
          });
        }
      }
    }
    await next();
  };
}

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get("user")) throw new AppError("UNAUTHENTICATED", "Please sign in.");
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const u = c.get("user");
  if (!u) throw new AppError("UNAUTHENTICATED", "Please sign in.");
  if (u.role !== "admin") throw new AppError("FORBIDDEN", "You do not have access to this.");
  await next();
};
