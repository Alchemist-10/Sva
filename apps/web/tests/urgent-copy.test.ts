import { describe, expect, it } from "vitest";
import { createT } from "@/lib/i18n/t";

describe("fixed 112 urgent message", () => {
  it("shows the English text in every locale until it is reviewed", () => {
    const english = createT("en-IN")("today.urgent.message");
    for (const locale of ["en-IN", "ml-IN", "hi-IN"] as const) {
      const text = createT(locale)("today.urgent.message");
      expect(text).toContain("112");
      expect(text).toBe(english);
    }
  });
});
