import { CircleResponse } from "@sva/contracts";
import { Hono } from "hono";
import type { AppEnv } from "../app";
import { requireAuth } from "../auth/middleware";
import type { AppDeps } from "../deps";
import { listCircleForUser } from "../services/summary";
import { actorOf } from "./subjects";

export function circleRoutes(deps: AppDeps, secret: string): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  r.use("/circle", requireAuth);

  r.get("/circle", async (c) => {
    const people = await deps.db.transaction((tx) => listCircleForUser(tx, actorOf(c, secret)));
    return c.json(CircleResponse.parse({ people }));
  });

  return r;
}
