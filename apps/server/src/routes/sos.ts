import { SosCancelResponse, SosRequest, SosResponse } from "@sva/contracts";
import { Hono } from "hono";
import type { AppEnv } from "../app";
import { requireAuth } from "../auth/middleware";
import type { AppDeps } from "../deps";
import { AppError } from "../errors";
import { RateLimiter } from "../ratelimit";
import { cancelSos, createSos, type SosLimiter } from "../services/sos";
import { actorOf, idParam } from "./subjects";

const HOUR = 60 * 60_000;

// 5 per subject per hour and 20 per account per day; the client still shows the card.
export function sosLimiter(now?: () => number): SosLimiter {
  const perSubject = new RateLimiter({ max: 5, windowMs: HOUR, now });
  const perUser = new RateLimiter({ max: 20, windowMs: 24 * HOUR, now });
  return (subjectId, userId) => {
    const a = perSubject.hit(`sos:s:${subjectId}`);
    const b = perUser.hit(`sos:u:${userId}`);
    if (!a.ok || !b.ok) {
      throw new AppError("RATE_LIMITED", "Too many alerts. Please call directly.", {
        retryable: true,
        headers: { "Retry-After": String(Math.max(a.retryAfterSec, b.retryAfterSec)) },
      });
    }
  };
}

export function sosRoutes(deps: AppDeps, secret: string): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  const limit = sosLimiter();
  r.use("/subjects/:id/sos", requireAuth);
  r.use("/sos/*", requireAuth);

  r.post("/subjects/:id/sos", async (c) => {
    const id = idParam(c.req.param("id"));
    const p = SosRequest.safeParse(await c.req.json().catch(() => null));
    if (!p.success) throw new AppError("INVALID_INPUT", "Some details were not valid.", { status: 422 });
    const res = await deps.db.transaction((tx) => createSos(tx, actorOf(c, secret), id, p.data, new Date(), limit));
    const out = SosResponse.parse({ sosId: res.sosId, status: res.status, sendAfter: res.sendAfter.toISOString(), recipientCount: res.recipientCount });
    return c.json(out, res.replayed ? 200 : 201);
  });

  r.post("/sos/:id/cancel", async (c) => {
    const id = idParam(c.req.param("id"));
    const res = await deps.db.transaction((tx) => cancelSos(tx, actorOf(c, secret), id, new Date()));
    return c.json(SosCancelResponse.parse(res));
  });

  return r;
}
