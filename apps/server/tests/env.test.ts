import { describe, expect, it, vi } from "vitest";
import { loadEnv } from "../src/env";

const SECRET = "x".repeat(32);

describe("loadEnv", () => {
  it("applies defaults", () => {
    const e = loadEnv({ BETTER_AUTH_SECRET: SECRET, DATABASE_URL: "postgres://a/b" });
    expect(e.PORT).toBe(4000);
    expect(e.HOST).toBe("0.0.0.0");
    expect(e.SVA_DOMAIN).toBe("localhost");
    expect(e.APP_ORIGIN).toBe("http://localhost:3000");
    expect(e.API_INTERNAL_URL).toBe("http://api:8000");
    expect(e.LOG_LEVEL).toBe("info");
    expect(e.SVA_KEYLESS_DEV).toBe(false);
  });

  it("rejects a missing secret when keyless dev is off", () => {
    expect(() => loadEnv({ NODE_ENV: "production", DATABASE_URL: "postgres://a/b" })).toThrow(/BETTER_AUTH_SECRET/);
    expect(() => loadEnv({ DATABASE_URL: "postgres://a/b" })).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("rejects a short secret", () => {
    expect(() => loadEnv({ BETTER_AUTH_SECRET: "short", DATABASE_URL: "postgres://a/b" })).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("rejects keyless dev on a real domain", () => {
    expect(() =>
      loadEnv({ SVA_KEYLESS_DEV: "true", SVA_DOMAIN: "sva.example.org", DATABASE_URL: "postgres://a/b" }),
    ).toThrow(/SVA_KEYLESS_DEV/);
    expect(() =>
      loadEnv({ SVA_KEYLESS_DEV: "true", SVA_DOMAIN: "sva.example.org", BETTER_AUTH_SECRET: SECRET, DATABASE_URL: "postgres://a/b" }),
    ).toThrow(/SVA_KEYLESS_DEV/);
  });

  it("generates an ephemeral secret with one warning in keyless dev on localhost", () => {
    const warn = vi.fn();
    const a = loadEnv({ SVA_KEYLESS_DEV: "true", DATABASE_URL: "postgres://a/b" }, warn);
    const b = loadEnv({ SVA_KEYLESS_DEV: "true", SVA_DOMAIN: "localhost", DATABASE_URL: "postgres://a/b" }, warn);
    expect(a.BETTER_AUTH_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(a.BETTER_AUTH_SECRET).not.toBe(b.BETTER_AUTH_SECRET);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain(a.BETTER_AUTH_SECRET);
  });

  it("requires DATABASE_URL and rejects bad enums", () => {
    expect(() => loadEnv({ BETTER_AUTH_SECRET: SECRET })).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ BETTER_AUTH_SECRET: SECRET, DATABASE_URL: "postgres://a/b", NODE_ENV: "staging" })).toThrow(/NODE_ENV/);
    expect(() => loadEnv({ BETTER_AUTH_SECRET: SECRET, DATABASE_URL: "postgres://a/b", SVA_KEYLESS_DEV: "yes" })).toThrow(/SVA_KEYLESS_DEV/);
  });
});
