// Primitives for the account-server contracts. They mirror the private helpers in
// ../index.ts; they cannot import them, because ../index.ts re-exports this folder and
// ES module hoisting would evaluate these files first.
import { z } from "zod";

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const ANY_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const INSTANT_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]{1,3})?Z$/;
const TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const TZ_RE = /^(UTC|[A-Za-z]+(\/[A-Za-z0-9_+-]+)+)$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

const cpCount = (s: string): number => Array.from(s).length;

const isRealDate = (s: string): boolean => {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

export const cpText = (min: number, max: number) =>
  z
    .string()
    .refine((s) => !LONE_SURROGATE.test(s) && cpCount(s) >= min && cpCount(s) <= max, `length must be ${min}..${max} code points`);

// Server rows use UUIDv7; device profile ids created before sync-ready ids are v4.
export const AnyUuid = z.string().regex(ANY_UUID_RE);
export const LocalDate = z.string().regex(DATE_RE).refine(isRealDate, "not a calendar date");
export const Instant = z.string().regex(INSTANT_RE).refine(isRealDate, "not a calendar date");
export const LocalTime = z.string().regex(TIME_RE);
export const Timezone = z.string().max(64).regex(TZ_RE);
export const IndianMobile = z.string().regex(/^\+91[6-9][0-9]{9}$/);
export const Base64Url = (min: number, max: number) => z.string().min(min).max(max).regex(BASE64URL_RE);

// Same values as Locale in ../index.ts (a test asserts they match).
export const ServerLocale = z.enum(["en-IN", "ml-IN", "hi-IN"]);
export const ServerWeekday = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
export const Role = z.enum(["user", "admin"]);
export const NonNegInt = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

export const uniqueValues = (xs: readonly string[]): boolean => new Set(xs).size === xs.length;
