import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SCHEMAS, canTransition } from "../src/index";

type Case = { schema: keyof typeof SCHEMAS; valid: boolean; why: string; data: unknown };

const FIX = join(import.meta.dirname, "..", "..", "fixtures");
const load = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const files = readdirSync(join(FIX, "cases")).filter((f) => f.endsWith(".json")).sort();

describe("shared contract fixtures", () => {
  it("covers every schema", () => {
    expect(files.length).toBeGreaterThanOrEqual(50);
    const used = new Set(files.map((f) => load<Case>(join(FIX, "cases", f)).schema));
    expect([...used].sort()).toEqual(Object.keys(SCHEMAS).sort());
  });

  it.each(files)("%s", (f) => {
    const c = load<Case>(join(FIX, "cases", f));
    const r = SCHEMAS[c.schema].safeParse(c.data);
    expect(r.success, `${c.why}: ${r.success ? "accepted" : r.error.issues[0]?.message}`).toBe(c.valid);
  });
});

describe("candidate transitions", () => {
  const ts = load<{ from: string; to: string; allowed: boolean }[]>(join(FIX, "transitions.json"));
  it.each(ts)("$from -> $to", (t) => expect(canTransition(t.from, t.to)).toBe(t.allowed));
});
