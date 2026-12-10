import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { errorResponse } from "../src/errors";
import { RateLimiter, rateLimit } from "../src/ratelimit";

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe("RateLimiter", () => {
  it("allows exactly max hits per window and resets after it", () => {
    const c = clock();
    const rl = new RateLimiter({ max: 3, windowMs: 60_000, now: c.now });
    expect([1, 2, 3].map(() => rl.hit("k").ok)).toEqual([true, true, true]);
    const denied = rl.hit("k");
    expect(denied.ok).toBe(false);
    expect(denied.retryAfterSec).toBe(60);
    c.advance(59_999);
    expect(rl.hit("k").ok).toBe(false);
    c.advance(1);
    expect(rl.hit("k").ok).toBe(true);
  });

  it("keeps keys independent", () => {
    const rl = new RateLimiter({ max: 1, windowMs: 1000, now: clock().now });
    expect(rl.hit("a").ok).toBe(true);
    expect(rl.hit("b").ok).toBe(true);
    expect(rl.hit("a").ok).toBe(false);
  });
});

describe("rateLimit middleware", () => {
  function app(c: ReturnType<typeof clock>) {
    const a = new Hono();
    a.onError((err, ctx) => errorResponse(ctx, err, crypto.randomUUID()));
    const keyFn = () => "client";
    a.get("/a", rateLimit({ keyPrefix: "a", max: 2, windowMs: 10_000, keyFn, now: c.now }), (ctx) => ctx.text("ok"));
    a.get("/b", rateLimit({ keyPrefix: "b", max: 2, windowMs: 10_000, keyFn, now: c.now }), (ctx) => ctx.text("ok"));
    return a;
  }

  it("returns 429 RATE_LIMITED with Retry-After on max + 1 and isolates prefixes", async () => {
    const c = clock();
    const a = app(c);
    expect((await a.request("/a")).status).toBe(200);
    expect((await a.request("/a")).status).toBe(200);
    const res = await a.request("/a");
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("10");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ error: { code: "RATE_LIMITED", retryable: true } });
    expect((await a.request("/b")).status).toBe(200);
    c.advance(10_000);
    expect((await a.request("/a")).status).toBe(200);
  });
});
