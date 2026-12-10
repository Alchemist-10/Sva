import { Hono } from "hono";
import { attachAuth, type AuthUser } from "./auth/middleware";
import type { AppDeps } from "./deps";
import { AppError, errorResponse } from "./errors";
import { mountRoutes } from "./routes/index";

export type AppEnv = { Variables: { requestId: string; user: AuthUser | null } };

export function createApp(deps: AppDeps): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    // UUIDv4: the shared ErrorEnvelope contract requires it.
    const requestId = crypto.randomUUID();
    c.set("requestId", requestId);
    const start = performance.now();
    await next();
    c.header("X-Request-Id", requestId);
    if (c.req.path.startsWith("/api/")) c.header("Cache-Control", "no-store");
    // Method and path only: query strings, headers and bodies may hold personal data.
    deps.logger.info("request", {
      requestId,
      route: `${c.req.method} ${c.req.path}`,
      status: c.res.status,
      durationMs: Math.round(performance.now() - start),
    });
  });

  app.use("*", attachAuth(deps.auth, deps.db));

  mountRoutes(app, deps);

  app.notFound((c) => errorResponse(c, new AppError("NOT_FOUND", "Not found."), c.get("requestId")));
  app.onError((err, c) => {
    const requestId = c.get("requestId") ?? crypto.randomUUID();
    if (!(err instanceof AppError) || err.status >= 500) {
      deps.logger.error("request failed", {
        requestId,
        route: `${c.req.method} ${c.req.path}`,
        meta: { code: err instanceof AppError ? err.code : "INTERNAL_ERROR", errorName: err.name },
      });
    }
    return errorResponse(c, err, requestId);
  });

  return app;
}
