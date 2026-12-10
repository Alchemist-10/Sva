import type { Hono } from "hono";
import type { AppEnv } from "../app";
import type { AppDeps } from "../deps";
import { randomBytes } from "node:crypto";
import { authRoutes } from "./auth";
import { circleRoutes } from "./circle";
import { emergencyCardRoutes } from "./emergencyCard";
import { healthRoutes } from "./health";
import { inviteRoutes } from "./invites";
import { linkRoutes } from "./links";
import { meRoutes } from "./me";
import { sosRoutes } from "./sos";
import { subjectRoutes } from "./subjects";
import { summaryRoutes } from "./summary";

// Each feature ticket appends its mount here.
export function mountRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  const secret = deps.secret ?? randomBytes(32).toString("hex");
  app.route("/api/v1", healthRoutes(deps));
  if (deps.auth) app.route("/api/auth", authRoutes(deps.auth, secret));
  app.route("/api/v1", meRoutes(deps, secret));
  app.route("/api/v1", subjectRoutes(deps, secret));
  app.route("/api/v1", inviteRoutes(deps, secret));
  app.route("/api/v1", linkRoutes(deps, secret));
  app.route("/api/v1", summaryRoutes(deps, secret));
  app.route("/api/v1", circleRoutes(deps, secret));
  app.route("/api/v1", sosRoutes(deps, secret));
  app.route("/api/v1", emergencyCardRoutes(deps, secret));
}
