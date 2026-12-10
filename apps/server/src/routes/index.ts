import type { Hono } from "hono";
import type { AppEnv } from "../app";
import type { AppDeps } from "../deps";
import { healthRoutes } from "./health";

// Each feature ticket appends its mount here.
export function mountRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  app.route("/api/v1", healthRoutes(deps));
}
