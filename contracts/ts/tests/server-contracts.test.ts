import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { describe, expect, it } from "vitest";
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  CARE_SCOPES,
  ErrorCode,
  KERALA_DISTRICTS,
  Locale,
  SERVER_ERROR_CODES,
  SERVER_SCHEMAS,
  ServerLocale,
} from "../src/index";

type Case = { valid: boolean; why: string; data: unknown };
type File = { schema: keyof typeof SERVER_SCHEMAS; cases: Case[] };

const DIR = join(import.meta.dirname, "fixtures", "server");
const files = readdirSync(DIR).filter((f) => f.endsWith(".json")).sort();
const load = (f: string): File => JSON.parse(readFileSync(join(DIR, f), "utf8")) as File;
const all = files.flatMap((f) => load(f).cases.map((c) => ({ file: f, schema: load(f).schema, ...c })));

describe("server contract fixtures", () => {
  it("cover every schema with a valid and an invalid case", () => {
    const seen = new Map<string, Set<boolean>>();
    for (const c of all) seen.set(c.schema, (seen.get(c.schema) ?? new Set()).add(c.valid));
    expect([...seen.keys()].sort()).toEqual(Object.keys(SERVER_SCHEMAS).sort());
    for (const [schema, kinds] of seen) expect([schema, [...kinds].sort()]).toEqual([schema, [false, true]]);
  });

  it.each(all.map((c) => [`${c.schema}: ${c.why}`, c] as const))("%s", (_, c) => {
    const r = SERVER_SCHEMAS[c.schema].safeParse(c.data);
    expect(r.success, `${c.why}: ${r.success ? "accepted" : r.error.issues[0]?.message}`).toBe(c.valid);
  });

  it("use synthetic contact data only", () => {
    const text = files.map((f) => readFileSync(join(DIR, f), "utf8")).join("\n");
    for (const email of text.match(/[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+/g) ?? []) expect(email).toMatch(/@example\.test$/);
    for (const phone of text.match(/\+91[0-9]{10}/g) ?? []) expect(phone).toMatch(/^\+919000000[0-9]{3}$/);
  });
});

describe("server contract invariants", () => {
  it("keeps the speech error codes in sync with ErrorCode and adds every SPEC 5.5 code", () => {
    expect(SERVER_ERROR_CODES.slice(0, ErrorCode.options.length)).toEqual(ErrorCode.options);
    for (const code of [
      "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "RATE_LIMITED", "INVITE_EXPIRED",
      "INVITE_USED", "LINK_REVOKED", "CONSENT_REQUIRED", "CHANNEL_NOT_LINKED", "REQUEST_EXPIRED",
    ]) {
      expect(SERVER_ERROR_CODES).toContain(code);
    }
    expect(new Set(SERVER_ERROR_CODES).size).toBe(SERVER_ERROR_CODES.length);
  });

  it("keeps locales and catalogues as specified", () => {
    expect(ServerLocale.options).toEqual(Locale.options);
    expect(CARE_SCOPES).toEqual(["view_adherence", "view_summary", "receive_sos", "receive_missed_dose", "manage_reminders", "edit_emergency_card"]);
    expect(BLOOD_GROUPS).toHaveLength(8);
    expect(BLOOD_COMPONENTS).toEqual(["whole_blood", "red_cells", "platelets", "plasma"]);
    expect(KERALA_DISTRICTS).toHaveLength(14);
    for (const d of KERALA_DISTRICTS) expect(d).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("makes every object schema strict", () => {
    const loose: string[] = [];
    const walk = (s: z.core.$ZodType, path: string, seen: Set<unknown>) => {
      if (seen.has(s)) return;
      seen.add(s);
      const def = s._zod.def as unknown as Record<string, unknown> & { type: string };
      if (def.type === "object") {
        const catchall = def.catchall as z.core.$ZodType | undefined;
        if (!catchall || catchall._zod.def.type !== "never") loose.push(path);
        const shape = def.shape as Record<string, z.core.$ZodType>;
        for (const [k, v] of Object.entries(shape)) walk(v, `${path}.${k}`, seen);
      }
      for (const key of ["innerType", "element", "in", "out", "schema"]) {
        const child = def[key] as z.core.$ZodType | undefined;
        if (child?._zod) walk(child, path, seen);
      }
      for (const key of ["options", "items"]) {
        const list = def[key];
        if (Array.isArray(list)) for (const c of list) if (c?._zod) walk(c, path, seen);
      }
    };
    for (const [name, schema] of Object.entries(SERVER_SCHEMAS)) walk(schema, name, new Set());
    expect(loose).toEqual([]);
  });
});
