import type { Hono } from "hono";
import type { AppEnv } from "../app";
import type { AppDeps } from "../deps";
import { randomBytes } from "node:crypto";
import { authRoutes } from "./auth";
import { healthRoutes } from "./health";
import { meRoutes } from "./me";

// Each feature ticket appends its mount here.
export function mountRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  const secret = deps.secret ?? randomBytes(32).toString("hex");
  app.route("/api/v1", healthRoutes(deps));
  if (deps.auth) app.route("/api/auth", authRoutes(deps.auth, secret));
  app.route("/api/v1", meRoutes(deps, secret));
}
