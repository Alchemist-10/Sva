import { PutSummaryRequest } from "@sva/contracts";
import { Hono } from "hono";
import type { AppEnv } from "../app";
import { requireAuth } from "../auth/middleware";
import type { AppDeps } from "../deps";
import { AppError } from "../errors";
import { upsertSummary, viewSummary } from "../services/summary";
import { actorOf, idParam } from "./subjects";

export function summaryRoutes(deps: AppDeps, secret: string): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  r.use("/subjects/:id/summary", requireAuth);

  r.put("/subjects/:id/summary", async (c) => {
    const id = idParam(c.req.param("id"));
    const p = PutSummaryRequest.safeParse(await c.req.json().catch(() => null));
    if (!p.success) throw new AppError("INVALID_INPUT", "Some details were not valid.");
    await deps.db.transaction((tx) => upsertSummary(tx, actorOf(c, secret), id, p.data.summary));
    return c.body(null, 204);
  });

  r.get("/subjects/:id/summary", async (c) => {
    const id = idParam(c.req.param("id"));
    return c.json(await viewSummary(deps.db, actorOf(c, secret), id));
  });

  return r;
}
