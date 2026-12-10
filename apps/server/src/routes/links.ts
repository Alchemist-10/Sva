import { PatchLinkRequest } from "@sva/contracts";
import { Hono } from "hono";
import type { AppEnv } from "../app";
import { requireAuth } from "../auth/middleware";
import type { AppDeps } from "../deps";
import { AppError } from "../errors";
import { revokeLink, updateLinkScopes } from "../services/care";
import { actorOf, idParam, linkJson } from "./subjects";

export function linkRoutes(deps: AppDeps, secret: string): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  r.use("/links/*", requireAuth);

  r.patch("/links/:id", async (c) => {
    const id = idParam(c.req.param("id"));
    const p = PatchLinkRequest.safeParse(await c.req.json().catch(() => null));
    if (!p.success) throw new AppError("INVALID_INPUT", "Choose at least one permission, or remove the person instead.");
    const l = await deps.db.transaction((tx) => updateLinkScopes(tx, actorOf(c, secret), id, p.data.scopes));
    return c.json(linkJson(l));
  });

  r.post("/links/:id/revoke", async (c) => {
    const id = idParam(c.req.param("id"));
    const l = await deps.db.transaction((tx) => revokeLink(tx, actorOf(c, secret), id));
    return c.json(linkJson(l));
  });

  return r;
}
