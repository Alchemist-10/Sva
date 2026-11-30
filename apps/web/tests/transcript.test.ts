import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURES } from "../lib/consultation/fixtures";
import { cleanText, segmentsFromText } from "../lib/consultation/segments";

describe("segmentsFromText", () => {
  it("splits paragraphs into unlabeled segments without timings", () => {
    const r = segmentsFromText("  First paragraph.\nsame paragraph\r\n\r\n\nSecond.  ");
    expect(r.ok && r.segments.map((s) => [s.text, s.speaker, s.startMs, s.endMs])).toEqual([
      ["First paragraph.\nsame paragraph", "unknown", null, null],
      ["Second.", "unknown", null, null],
    ]);
  });

  it("rejects empty, too many and oversized input", () => {
    expect(segmentsFromText(" \n\n ").ok).toBe(false);
    expect(segmentsFromText(Array(51).fill("x").join("\n\n")).ok).toBe(false);
    expect(segmentsFromText("ക".repeat(5001)).ok).toBe(false);
    expect(segmentsFromText("ക".repeat(5000)).ok).toBe(true);
  });

  it("strips control and bidi-override characters but keeps Indic joiners", () => {
    expect(cleanText("a\u0000b‮c\u0007")).toBe("abc");
    expect(cleanText("ന്‍മ")).toBe("ന്‍മ");
    expect(cleanText("<script>alert(1)</script>")).toBe("<script>alert(1)</script>");
  });
});

describe("demo fixtures", () => {
  it("match fixtures/audio/corpus.json exactly", () => {
    const corpus = JSON.parse(readFileSync(join(__dirname, "../../../fixtures/audio/corpus.json"), "utf8"));
    for (const f of FIXTURES) {
      const item = corpus.items.find((i: { id: string }) => i.id === f.id);
      expect(item, f.id).toBeDefined();
      expect(f.locale).toBe(item.locale);
      expect(f.segments).toEqual(item.segments.map((s: { text: string }) => s.text));
    }
    expect(new Set(FIXTURES.map((f) => f.locale))).toEqual(new Set(["en-IN", "ml-IN", "hi-IN"]));
  });
});
