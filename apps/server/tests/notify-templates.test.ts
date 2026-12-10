import { describe, expect, it } from "vitest";
import { renderTemplate, TEMPLATE_VARS, TEMPLATES, TemplateError } from "../src/notify/templates/index";
import { LOCALES, TEMPLATE_IDS } from "../src/notify/types";

const FORBIDDEN = /\bmissed\b|monitor|help is (coming|on the way)|diagnos/i;

describe("templates", () => {
  for (const loc of LOCALES) {
    for (const id of TEMPLATE_IDS) {
      it(`${loc} ${id} renders fully and passes wording rules`, () => {
        const e = TEMPLATES[loc][id];
        expect(e).toBeDefined();
        expect(FORBIDDEN.test(e.text) || FORBIDDEN.test(e.title)).toBe(false);
        const used = [...`${e.title} ${e.text}`.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
        expect([...new Set(used)]).toEqual([...TEMPLATE_VARS[id]].sort());
        const vars = Object.fromEntries(TEMPLATE_VARS[id].map((v) => [v, `V${v}`]));
        const r = renderTemplate(id, loc, vars);
        expect(`${r.title} ${r.body}`).not.toMatch(/[{}]/);
        if (loc !== "en") expect(e.reviewed).toBe(false);
      });
    }
  }

  it("SOS text points to 112 in every locale", () => {
    for (const loc of LOCALES) expect(TEMPLATES[loc].sos_alert.text).toContain("112");
  });

  it("throws on a missing var", () => {
    expect(() => renderTemplate("link_joined", "en", {})).toThrow(TemplateError);
  });
});
