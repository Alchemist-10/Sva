import { CareLink, CreateInviteRequest, CreateInviteResponse, ListLinksResponse, PutSubjectRequest, SubjectResponse } from "@sva/contracts";
import { Hono, type Context } from "hono";
import type { AppEnv } from "../app";
import { requireAuth } from "../auth/middleware";
import type { AppDeps } from "../deps";
import { AppError } from "../errors";
import { ipHash } from "../log";
import { clientIp } from "../ratelimit";
import { createInvite, eraseSubject, listLinks, registerSubject, type Actor, type LinkView } from "../services/care";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A malformed id is reported like a missing one, so the shape is not an oracle either.
export function idParam(v: string): string {
  if (!UUID.test(v)) throw new AppError("NOT_FOUND", "Not found.");
  return v;
}

export const linkJson = (l: LinkView) =>
  CareLink.parse({ ...l, createdAt: l.createdAt.toISOString(), revokedAt: l.revokedAt?.toISOString() ?? null });

export function actorOf(c: Context<AppEnv>, secret: string): Actor {
  return { user: c.get("user")!, requestId: c.get("requestId"), ipHash: ipHash(clientIp(c), secret) };
}

async function body<T>(c: Context<AppEnv>, schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } }): Promise<T> {
  const p = schema.safeParse(await c.req.json().catch(() => null));
  if (!p.success) throw new AppError("INVALID_INPUT", "Some details were not valid.");
  return p.data;
}

export function subjectRoutes(deps: AppDeps, secret: string): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  r.use("/subjects/*", requireAuth);

  r.put("/subjects/:id", async (c) => {
    const id = idParam(c.req.param("id"));
    const b = await body(c, PutSubjectRequest);
    const s = await deps.db.transaction((tx) => registerSubject(tx, actorOf(c, secret), { id, ...b }));
    return c.json(SubjectResponse.parse({ ...s, createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString() }));
  });

  r.delete("/subjects/:id", async (c) => {
    const id = idParam(c.req.param("id"));
    await deps.db.transaction((tx) => eraseSubject(tx, actorOf(c, secret), id));
    return c.body(null, 204);
  });

  r.post("/subjects/:id/invites", async (c) => {
    const id = idParam(c.req.param("id"));
    const b = await body(c, CreateInviteRequest);
    const inv = await deps.db.transaction((tx) =>
      createInvite(tx, actorOf(c, secret), secret, { subjectId: id, scopes: b.scopes, inviteeHint: b.inviteeHint }),
    );
    return c.json(CreateInviteResponse.parse({ ...inv, expiresAt: inv.expiresAt.toISOString() }), 201);
  });

  r.get("/subjects/:id/links", async (c) => {
    const id = idParam(c.req.param("id"));
    const links = await listLinks(deps.db, actorOf(c, secret), id);
    return c.json(ListLinksResponse.parse({ links: links.map(linkJson) }));
  });

  return r;
}
