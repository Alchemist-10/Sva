import { describe, expect, it } from "vitest";
import { createT, formatDate, formatDateTime, formatNumber, formatTime, translate } from "@/lib/i18n/t";
import { MESSAGES } from "@/lib/i18n/messages";
import { shell } from "@/lib/i18n/messages/shell";
import type { FeatureCatalog } from "@/lib/i18n/types";

type K = "doses" | "greet" | "onlyEn";
const cat: FeatureCatalog<K> = {
  en: { doses: { one: "{count} dose", other: "{count} doses" }, greet: "Hello {name}", onlyEn: "English only" },
  ml: { doses: { one: "{count} ഡോസ്", other: "{count} ഡോസുകൾ", reviewed: false }, greet: { text: "നമസ്കാരം {name}", reviewed: false }, onlyEn: { text: "", reviewed: false } },
  hi: { doses: { one: "{count} खुराक", other: "{count} खुराकें", reviewed: false }, greet: { text: "  ", reviewed: false }, onlyEn: { text: "", reviewed: false } },
};

describe("translate", () => {
  it("selects plural forms with Intl.PluralRules per locale", () => {
    expect([0, 1, 2].map((n) => translate(cat, "doses", "en-IN", { count: n }))).toEqual(["0 doses", "1 dose", "2 doses"]);
    expect([0, 1, 2].map((n) => translate(cat, "doses", "ml-IN", { count: n }))).toEqual(["0 ഡോസുകൾ", "1 ഡോസ്", "2 ഡോസുകൾ"]);
    // CLDR Hindi treats 0 as "one".
    expect([0, 1, 2].map((n) => translate(cat, "doses", "hi", { count: n }))).toEqual(["0 खुराक", "1 खुराक", "2 खुराकें"]);
  });

  it("interpolates placeholders and leaves unknown ones visible", () => {
    expect(translate(cat, "greet", "en", { name: "Meera" })).toBe("Hello Meera");
    expect(translate(cat, "greet", "ml-IN", { name: "Meera" })).toBe("നമസ്കാരം Meera");
    expect(translate(cat, "greet", "en")).toBe("Hello {name}");
  });

  it("falls back to English for empty or missing translations, never the key", () => {
    expect(translate(cat, "onlyEn", "ml-IN")).toBe("English only");
    expect(translate(cat, "greet", "hi-IN", { name: "Arjun" })).toBe("Hello Arjun");
    const partial = { ...cat, hi: { doses: cat.hi.doses, greet: cat.hi.greet } } as unknown as FeatureCatalog<K>;
    expect(translate(partial, "onlyEn", "hi-IN")).toBe("English only");
  });

  it("createT uses the merged app catalog", () => {
    expect(createT("en-IN")("shell.nav.today")).toBe("Today");
    expect(createT("hi-IN")("shell.nav.today")).toBe("आज");
    expect(createT("ml-IN")("shell.profile.aria", { name: "Meera" })).toContain("Meera");
    expect(createT("en-IN")("shell.badge.earlyAccessShort")).toBe("Early access");
  });
});

describe("Intl formatters", () => {
  const iso = "2026-12-10T20:00:00Z";
  it("formats dates and times in the given time zone", () => {
    expect(formatDate(iso, "en-IN", "Asia/Kolkata")).toBe("11 Dec 2026");
    expect(formatDate(iso, "en-IN", "UTC")).toBe("10 Dec 2026");
    for (const l of ["ml-IN", "hi-IN"] as const) {
      expect(formatDate(iso, l, "Asia/Kolkata")).toMatch(/11.*2026|2026.*11/);
      expect(formatDateTime(iso, l, "Asia/Kolkata")).toMatch(/1:30/);
    }
    expect(formatTime(iso, "en-IN", "Asia/Kolkata")).toMatch(/^1:30\s?am$/i);
    expect(formatDate(iso, "en-IN", "Asia/Kolkata", { weekday: "long" })).toBe("Friday");
  });

  it("formats numbers with Indian grouping", () => {
    for (const l of ["en-IN", "ml-IN", "hi-IN"] as const) expect(formatNumber(1234567.5, l)).toBe("12,34,567.5");
  });
});

describe("shell catalog", () => {
  it("has identical keys in every locale, all drafts unreviewed", () => {
    const keys = Object.keys(shell.en).sort();
    expect(Object.keys(shell.ml).sort()).toEqual(keys);
    expect(Object.keys(shell.hi).sort()).toEqual(keys);
    for (const v of [...Object.values(shell.ml), ...Object.values(shell.hi)]) expect(v.reviewed).toBe(false);
    for (const k of keys) expect(k.startsWith("shell.")).toBe(true);
    expect(Object.keys(MESSAGES.en)).toEqual(expect.arrayContaining(keys));
  });
});
