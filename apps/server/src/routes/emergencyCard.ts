import { EmergencyCardShareable } from "@sva/contracts";
import { Hono } from "hono";
import type { AppEnv } from "../app";
import { requireAuth } from "../auth/middleware";
import type { AppDeps } from "../deps";
import { AppError } from "../errors";
import { CARD_MAX_BYTES, saveEmergencyCard } from "../services/sos";
import { actorOf, idParam } from "./subjects";

export function emergencyCardRoutes(deps: AppDeps, secret: string): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  r.use("/subjects/:id/emergency-card", requireAuth);

  r.put("/subjects/:id/emergency-card", async (c) => {
    const id = idParam(c.req.param("id"));
    const raw = await c.req.text().catch(() => "");
    if (Buffer.byteLength(raw, "utf8") > CARD_MAX_BYTES) throw new AppError("INVALID_INPUT", "The card is too long.", { status: 413 });
    let v: unknown;
    try {
      v = JSON.parse(raw);
    } catch {
      v = null;
    }
    const p = EmergencyCardShareable.safeParse(v);
    if (!p.success) throw new AppError("INVALID_INPUT", "Some details were not valid.");
    await deps.db.transaction((tx) => saveEmergencyCard(tx, actorOf(c, secret), id, p.data));
    c.header("Cache-Control", "no-store");
    return c.body(null, 204);
  });

  return r;
}
