import { ErrorEnvelope } from "@sva/contracts";
import { describe, expect, it } from "vitest";
import { APP_ERROR_STATUS, AppError, AppErrorCode, errorEnvelope } from "../src/errors";
import { createLogger, ipHash } from "../src/log";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("errors", () => {
  it("maps every code to its HTTP status", () => {
    const expected: Record<AppErrorCode, number> = {
      INVALID_INPUT: 400, CONSENT_REQUIRED: 403, UNSUPPORTED_MEDIA: 415, AUDIO_TOO_LONG: 413,
      NO_SPEECH: 422, MODEL_UNAVAILABLE: 503, PROVIDER_TIMEOUT: 504, PROVIDER_UNAVAILABLE: 503,
      UNSUPPORTED_LOCALE: 422, EXTRACTION_UNCERTAIN: 422, BUSY: 503, INTERNAL_ERROR: 500,
      UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, RATE_LIMITED: 429,
      INVITE_EXPIRED: 410, INVITE_USED: 409, LINK_REVOKED: 410, CHANNEL_NOT_LINKED: 409,
      REQUEST_EXPIRED: 410,
    };
    expect(APP_ERROR_STATUS).toEqual(expected);
    for (const code of AppErrorCode.options) expect(new AppError(code, "x").status).toBe(expected[code]);
    expect(new AppError("CONFLICT", "x", { status: 422 }).status).toBe(422);
  });

  it("builds a contract-valid envelope with a single-line message", () => {
    const id = crypto.randomUUID();
    const env = errorEnvelope("PROVIDER_UNAVAILABLE", "line one\r\nline two\n", id, true);
    expect(env.error.message).toBe("line one line two");
    expect(env.requestId).toMatch(V4);
    expect(ErrorEnvelope.parse(env)).toEqual(env);
  });

  it("never returns an empty or overlong message", () => {
    expect(errorEnvelope("INTERNAL_ERROR", " \n ", crypto.randomUUID()).error.message.length).toBeGreaterThan(0);
    expect(Array.from(errorEnvelope("INTERNAL_ERROR", "a".repeat(500), crypto.randomUUID()).error.message)).toHaveLength(200);
  });
});

describe("logger", () => {
  it("writes one JSON line and strips sensitive keys at any depth", () => {
    const lines: string[] = [];
    const log = createLogger((l) => lines.push(l), "debug");
    log.info("request done", {
      requestId: "r1",
      route: "/api/v1/x",
      status: 200,
      durationMs: 3,
      meta: {
        authorization: "Bearer SECRET-TOKEN",
        Email: "amma@example.test",
        phone: "+910000000000",
        nested: { transcript: "I took two tablets", notes: "pain at night", medicineName: "Metformin" },
        list: [{ cookie: "sid=abc" }],
        count: 2,
      },
    });
    expect(lines).toHaveLength(1);
    const out = lines[0]!;
    expect(out).not.toMatch(/\n/);
    for (const leak of ["SECRET-TOKEN", "amma@example.test", "+910000000000", "two tablets", "pain at night", "Metformin", "sid=abc"]) {
      expect(out).not.toContain(leak);
    }
    const rec = JSON.parse(out);
    expect(rec).toMatchObject({ level: "info", msg: "request done", requestId: "r1", route: "/api/v1/x", status: 200, durationMs: 3 });
    expect(rec.meta.count).toBe(2);
    expect(typeof rec.ts).toBe("string");
  });

  it("drops records below the level", () => {
    const lines: string[] = [];
    const log = createLogger((l) => lines.push(l), "warn");
    log.info("hidden");
    log.error("shown");
    expect(lines).toHaveLength(1);
  });

  it("hashes IPs deterministically per secret without exposing them", () => {
    const a = ipHash("203.0.113.7", "s1");
    expect(a.equals(ipHash("203.0.113.7", "s1"))).toBe(true);
    expect(a.equals(ipHash("203.0.113.7", "s2"))).toBe(false);
    expect(a).toHaveLength(32);
    expect(a.toString("utf8")).not.toContain("203.0.113.7");
    expect(a.toString("hex")).not.toContain("203.0.113.7");
  });
});
