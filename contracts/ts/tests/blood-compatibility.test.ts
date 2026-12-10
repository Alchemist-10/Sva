import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ABO_RH_GROUPS, COMPATIBILITY_SOURCES, TRANSFUSION_COMPONENTS, donorGroupsFor } from "../src/blood/compatibility";
import { BLOOD_COMPONENTS, BLOOD_GROUPS } from "../src/server/donors";

const abo = (g: string) => g.slice(0, -1);
const neg = (g: string) => g.endsWith("-");

describe("blood compatibility table", () => {
  it("uses the donor contract values", () => {
    expect([...ABO_RH_GROUPS]).toEqual([...BLOOD_GROUPS]);
    expect([...TRANSFUSION_COMPONENTS]).toEqual([...BLOOD_COMPONENTS]);
  });

  it("lists the exact match first, with no duplicates", () => {
    for (const c of TRANSFUSION_COMPONENTS)
      for (const p of ABO_RH_GROUPS) {
        const d = donorGroupsFor(p, c);
        expect(d[0]).toBe(p);
        expect(new Set(d).size).toBe(d.length);
      }
  });

  it("O- red cells serve every patient group", () => {
    for (const p of ABO_RH_GROUPS) expect(donorGroupsFor(p, "red_cells")).toContain("O-");
  });

  it("AB+ accepts all eight red-cell donor groups", () => {
    expect([...donorGroupsFor("AB+", "red_cells")].sort()).toEqual([...ABO_RH_GROUPS].sort());
  });

  it("A+ red-cell donors are exactly A+, A-, O+, O-", () => {
    expect(donorGroupsFor("A+", "red_cells")).toEqual(["A+", "A-", "O+", "O-"]);
  });

  it("Rh-negative patient never gets an Rh-positive red-cell, platelet or whole-blood donor (NSBC 8.12.1)", () => {
    for (const c of ["red_cells", "platelets", "whole_blood"] as const)
      for (const p of ABO_RH_GROUPS.filter(neg))
        for (const d of donorGroupsFor(p, c)) expect(neg(d), `${c} ${p} <- ${d}`).toBe(true);
  });

  it("plasma is ABO-reverse and ignores Rh", () => {
    expect([...donorGroupsFor("O+", "plasma")].sort()).toEqual([...ABO_RH_GROUPS].sort());
    expect(donorGroupsFor("AB-", "plasma").every((d) => abo(d) === "AB")).toBe(true);
    for (const p of ABO_RH_GROUPS) {
      const d = donorGroupsFor(p, "plasma");
      expect(d).toContain(abo(p) + "+");
      expect(d).toContain(abo(p) + "-");
    }
  });

  it("red-cell relation matches its inverse table", () => {
    const rec = new Map<string, Set<string>>();
    for (const p of ABO_RH_GROUPS)
      for (const d of donorGroupsFor(p, "red_cells")) rec.set(d, (rec.get(d) ?? new Set()).add(p));
    for (const p of ABO_RH_GROUPS)
      for (const d of donorGroupsFor(p, "red_cells")) expect(rec.get(d)?.has(p)).toBe(true);
    expect(rec.get("O-")?.size).toBe(8);
    expect(rec.get("AB+")?.size).toBe(1);
  });

  it("orders compatible groups narrowest first", () => {
    for (const c of TRANSFUSION_COMPONENTS) {
      const cnt = (d: string) => ABO_RH_GROUPS.filter((p) => donorGroupsFor(p, c).includes(d as never)).length;
      for (const p of ABO_RH_GROUPS) {
        const rest = donorGroupsFor(p, c).slice(1).map(cnt);
        expect(rest).toEqual([...rest].sort((a, b) => a - b));
      }
    }
  });

  it("every source id cited in the research doc exists", () => {
    const doc = readFileSync(join(import.meta.dirname, "..", "..", "..", "docs", "research", "blood-compatibility.md"), "utf8");
    const ids = [...doc.matchAll(/\[src:([a-z0-9-]+)\]/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    const known = new Set(COMPATIBILITY_SOURCES.map((s) => s.id));
    for (const id of ids) expect(known.has(id ?? "")).toBe(true);
  });
});
