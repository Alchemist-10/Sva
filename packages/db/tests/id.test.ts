import { describe, expect, it } from "vitest";
import { newId } from "../src/id";

const V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("newId", () => {
  it("returns a lowercase RFC 9562 version 7 UUID", () => {
    const id = newId();
    expect(id).toHaveLength(36);
    expect(id).toMatch(V7);
  });

  it("encodes the injected clock in the first 48 bits", () => {
    const now = Date.UTC(2026, 11, 10, 8, 30, 0, 123);
    const hex = newId(now).replace(/-/g, "").slice(0, 12);
    expect(parseInt(hex, 16)).toBe(now);
  });

  it("stays unique and ascending for 10000 ids in one millisecond", () => {
    const now = Date.UTC(2026, 11, 10);
    const ids = Array.from({ length: 10000 }, () => newId(now));
    expect(new Set(ids).size).toBe(ids.length);
    for (let i = 1; i < ids.length; i++) {
      expect((ids[i] ?? "") > (ids[i - 1] ?? "")).toBe(true);
    }
    for (const id of ids) expect(id).toMatch(V7);
  });

  it("never goes backwards when the clock does", () => {
    const a = newId(Date.UTC(2026, 11, 10, 0, 0, 1));
    const b = newId(Date.UTC(2026, 11, 10, 0, 0, 0));
    expect(b > a).toBe(true);
  });
});
