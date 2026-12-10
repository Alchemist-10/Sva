import { ErrorEnvelope } from "@sva/contracts";
import { Hono } from "hono";
import { afterAll, describe, expect, it } from "vitest";
import type { errorEnvelope } from "../src/errors";
import { DEAD_DB_URL, testApp } from "./helpers/app";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DB_URL = process.env.DATABASE_URL;

function expectEnvelope(body: unknown, code: string) {
  const b = body as ReturnType<typeof errorEnvelope>;
  expect(Object.keys(b).sort()).toEqual(["error", "requestId"]);
  expect(Object.keys(b.error).sort()).toEqual(["code", "message", "retryable"]);
  expect(b.error.code).toBe(code);
  expect(b.error.message).not.toMatch(/[\r\n]/);
  expect(b.requestId).toMatch(V4);
}

describe("app without a database", () => {
  const t = testApp(DEAD_DB_URL);
  afterAll(() => t.close());

  it("serves livez with no-store and a request id", async () => {
    const res = await t.app.request("/api/v1/livez");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Request-Id")).toMatch(V4);
  });

  it("returns 503 PROVIDER_UNAVAILABLE when the database query fails", async () => {
    const res = await t.app.request("/api/v1/health");
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = ErrorEnvelope.parse(await res.json());
    expectEnvelope(body, "PROVIDER_UNAVAILABLE");
    expect(body.error.retryable).toBe(true);
    expect(res.headers.get("X-Request-Id")).toBe(body.requestId);
  });

  it("returns a JSON 404 envelope for unknown routes", async () => {
    for (const path of ["/api/v1/nope", "/api/v1/nope?email=amma@example.test", "/elsewhere"]) {
      const res = await t.app.request(path);
      expect(res.status).toBe(404);
      expect(res.headers.get("Content-Type")).toMatch(/application\/json/);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expectEnvelope(await res.json(), "NOT_FOUND");
    }
  });

  it("logs method and path only, never query strings or headers", async () => {
    await t.app.request("/api/v1/livez?token=abc123&email=amma@example.test", {
      headers: { authorization: "Bearer zzz-secret", cookie: "sid=s3" },
    });
    const all = t.lines.join("\n");
    for (const leak of ["abc123", "amma@example.test", "zzz-secret", "sid=s3"]) expect(all).not.toContain(leak);
    expect(all).toContain('"route":"GET /api/v1/livez"');
  });
});

describe("unhandled errors", () => {
  it("become a generic 500 envelope without the internal message", async () => {
    const t = testApp(DEAD_DB_URL);
    const boom = new Hono();
    boom.get("/boom", () => {
      throw new Error("relation users does not exist; email=amma@example.test");
    });
    t.app.route("/api/v1", boom);
    const res = await t.app.request("/api/v1/boom");
    expect(res.status).toBe(500);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = ErrorEnvelope.parse(await res.json());
    expectEnvelope(body, "INTERNAL_ERROR");
    expect(JSON.stringify(body)).not.toContain("relation");
    expect(t.lines.join("\n")).not.toContain("amma@example.test");
    await t.close();
  });
});

describe.skipIf(!DB_URL)("app with Postgres", () => {
  const t = testApp(DB_URL ?? "");
  afterAll(() => t.close());

  it("reports health ready", async () => {
    const res = await t.app.request("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true, db: "ready", schemaVersion: "1.0" });
  });
});
