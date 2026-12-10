import { AcceptInviteResponse } from "@sva/contracts";
import { Hono } from "hono";
import type { AppEnv } from "../app";
import { requireAuth } from "../auth/middleware";
import type { AppDeps } from "../deps";
import { AppError } from "../errors";
import { rateLimit } from "../ratelimit";
import { acceptInvite } from "../services/care";
import { actorOf, linkJson } from "./subjects";

const CODE = /^(?:[0-9]{6}|[A-Za-z0-9_-]{22,64})$/;

export function inviteRoutes(deps: AppDeps, secret: string): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  r.post(
    "/invites/:code/accept",
    requireAuth,
    // Per signed-in user: a 6-digit code is guessable, so attempts are capped per account.
    rateLimit({ keyPrefix: "invite_accept", max: 10, windowMs: 15 * 60 * 1000, keyFn: (c) => (c.get("user") as { id: string }).id }),
    async (c) => {
      const code = c.req.param("code");
      if (!CODE.test(code)) throw new AppError("NOT_FOUND", "This invite was not found.");
      const link = await acceptInvite(deps.db, actorOf(c, secret), secret, code);
      return c.json(AcceptInviteResponse.parse(linkJson(link)));
    },
  );
  return r;
}
