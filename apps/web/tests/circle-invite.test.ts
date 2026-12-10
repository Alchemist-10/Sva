import { describe, expect, it } from "vitest";
import { circleErrorKey, inviteLink, parseJoinHash, spokenCode } from "../lib/circle/invite";
import { qrMatrix } from "../lib/circle/qr";

describe("invite link", () => {
  it("puts the code in the fragment, never in the query", () => {
    const link = inviteLink("https://sva.example", "123456");
    expect(link).toBe("https://sva.example/join#code=123456");
    expect(new URL(link).search).toBe("");
  });

  it("drops a trailing slash on the origin", () => {
    expect(inviteLink("https://sva.example/", "123456")).toBe("https://sva.example/join#code=123456");
  });
});

describe("parseJoinHash", () => {
  it("returns the six digits from a valid fragment", () => {
    expect(parseJoinHash("#code=123456")).toBe("123456");
  });

  it.each(["#code=12345", "#code=abcdef", "#code=123456&x=1", "#code=123456 ", "code=123456", "", "#code=1234567"])(
    "rejects %j",
    (hash) => {
      expect(parseJoinHash(hash)).toBeNull();
    },
  );
});

describe("spokenCode", () => {
  it("separates digits with spaces so they are read one by one", () => {
    expect(spokenCode("123456")).toBe("1 2 3 4 5 6");
  });
});

describe("circleErrorKey", () => {
  it("gives each invite error its own message", () => {
    expect(circleErrorKey("INVITE_EXPIRED")).toBe("circle.error.expired");
    expect(circleErrorKey("INVITE_USED")).toBe("circle.error.used");
    expect(circleErrorKey("NOT_FOUND")).toBe("circle.error.notFound");
    expect(circleErrorKey("RATE_LIMITED")).toBe("circle.error.rateLimited");
  });

  it("falls back to the generic message for anything else", () => {
    expect(circleErrorKey("INTERNAL_ERROR")).toBe("circle.error.generic");
    expect(circleErrorKey("BAD_RESPONSE")).toBe("circle.error.generic");
  });
});

describe("qrMatrix", () => {
  const link = "https://sva.example/join#code=123456";

  it("is square and sized for a 40 character link", () => {
    const m = qrMatrix(link);
    expect(m.length).toBeGreaterThanOrEqual(21);
    expect(m.length).toBeLessThanOrEqual(41);
    for (const row of m) expect(row).toHaveLength(m.length);
  });

  it("is deterministic for the same text", () => {
    expect(qrMatrix(link)).toEqual(qrMatrix(link));
  });
});
