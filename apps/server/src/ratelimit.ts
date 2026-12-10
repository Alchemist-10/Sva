import type { Context, MiddlewareHandler } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";
import { AppError } from "./errors";

interface Bucket {
  count: number;
  resetAt: number;
}

export interface HitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

// Fixed-window counter in memory. One server process at showcase scale, so no shared
// store; Caddy has no rate-limit module in our build.
export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly max: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private lastSweep = 0;

  constructor(opts: { max: number; windowMs: number; now?: () => number }) {
    this.max = opts.max;
    this.windowMs = opts.windowMs;
    this.now = opts.now ?? Date.now;
  }

  hit(key: string): HitResult {
    const t = this.now();
    this.sweep(t);
    let b = this.buckets.get(key);
    if (!b || t >= b.resetAt) {
      b = { count: 0, resetAt: t + this.windowMs };
      this.buckets.set(key, b);
    }
    b.count += 1;
    const ok = b.count <= this.max;
    return { ok, remaining: Math.max(this.max - b.count, 0), retryAfterSec: ok ? 0 : Math.ceil((b.resetAt - t) / 1000) };
  }

  private sweep(t: number): void {
    if (t - this.lastSweep < this.windowMs) return;
    this.lastSweep = t;
    for (const [k, b] of this.buckets) if (t >= b.resetAt) this.buckets.delete(k);
  }
}

export function clientIp(c: Context): string {
  // Caddy is the only client in production and sets X-Forwarded-For.
  const fwd = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  if (fwd) return fwd;
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    return "unknown";
  }
}

export function rateLimit(opts: {
  keyPrefix: string;
  max: number;
  windowMs: number;
  keyFn?: (c: Context) => string;
  now?: () => number;
}): MiddlewareHandler {
  const rl = new RateLimiter({ max: opts.max, windowMs: opts.windowMs, now: opts.now });
  const keyFn = opts.keyFn ?? clientIp;
  return async (c, next) => {
    const r = rl.hit(`${opts.keyPrefix}:${keyFn(c)}`);
    if (!r.ok) {
      throw new AppError("RATE_LIMITED", "Too many requests. Please wait a moment and try again.", {
        retryable: true,
        headers: { "Retry-After": String(r.retryAfterSec) },
      });
    }
    await next();
  };
}
