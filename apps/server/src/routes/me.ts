import { DeleteMeResponse, MeResponse, PatchMeRequest } from "@sva/contracts";
import { pushSubscriptions, telegramLinks, user } from "@sva/db";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import type { AppEnv } from "../app";
import { requireAuth } from "../auth/middleware";
import type { AppDeps } from "../deps";
import { AppError } from "../errors";
import { ipHash } from "../log";
import { clientIp } from "../ratelimit";
import { eraseAccount } from "../services/erasure";

const LOCALES = ["en-IN", "ml-IN", "hi-IN"] as const;
const asLocale = (v: string | null) => LOCALES.find((l) => l === v) ?? null;

export function meRoutes(deps: AppDeps, secret: string): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  r.use("/me", requireAuth);

  async function loadMe(userId: string) {
    const [u] = await deps.db.select().from(user).where(eq(user.id, userId)).limit(1);
    if (!u) throw new AppError("UNAUTHENTICATED", "Please sign in.");
    const [tg] = await deps.db
      .select({ id: telegramLinks.userId })
      .from(telegramLinks)
      .where(and(eq(telegramLinks.userId, userId), isNull(telegramLinks.unlinkedAt)))
      .limit(1);
    const [push] = await deps.db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), isNull(pushSubscriptions.revokedAt)))
      .limit(1);
    return MeResponse.parse({
      id: u.id,
      email: u.email,
      emailVerified: u.emailVerified,
      name: u.name || null,
      role: u.role === "admin" ? "admin" : "user",
      locale: asLocale(u.locale),
      timezone: u.timezone,
      phone: u.phone,
      channels: { telegram: Boolean(tg), push: Boolean(push) },
      createdAt: u.createdAt.toISOString(),
    });
  }

  r.get("/me", async (c) => c.json(await loadMe(c.get("user")!.id)));

  r.patch("/me", async (c) => {
    const parsed = PatchMeRequest.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw new AppError("INVALID_INPUT", "Some details were not valid.");
    const p = parsed.data;
    await deps.db
      .update(user)
      .set({
        ...(p.name !== undefined ? { name: p.name ?? "" } : {}),
        ...(p.locale !== undefined ? { locale: p.locale } : {}),
        ...(p.timezone !== undefined ? { timezone: p.timezone } : {}),
        ...(p.phone !== undefined ? { phone: p.phone } : {}),
      })
      .where(eq(user.id, c.get("user")!.id));
    return c.json(await loadMe(c.get("user")!.id));
  });

  r.delete("/me", async (c) => {
    const me = c.get("user")!;
    const res = await deps.db.transaction((tx) => eraseAccount(tx, me.id, ipHash(clientIp(c), secret)));
    return c.json(DeleteMeResponse.parse({ deleted: true, erasedSubjectIds: res.erasedSubjectIds }));
  });

  return r;
}
