import { MESSAGES, type MessageKey } from "./messages";
import type { EnMessageValue, FeatureCatalog, LocaleCode, MessageVars, ShortLocale, TranslatedMessageValue } from "./types";

export type TFunction = (key: MessageKey, vars?: MessageVars) => string;

const SHORT: Record<LocaleCode, ShortLocale> = { "en-IN": "en", "ml-IN": "ml", "hi-IN": "hi" };
const FULL: Record<ShortLocale, LocaleCode> = { en: "en-IN", ml: "ml-IN", hi: "hi-IN" };

export const toShort = (l: LocaleCode | ShortLocale): ShortLocale => (l in SHORT ? SHORT[l as LocaleCode] : (l as ShortLocale));
const toFull = (l: LocaleCode | ShortLocale): LocaleCode => FULL[toShort(l)];

function interpolate(s: string, vars?: MessageVars): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

function pick(v: EnMessageValue | TranslatedMessageValue | undefined, locale: LocaleCode, count: number | undefined): string {
  if (v === undefined) return "";
  if (typeof v === "string") return v;
  if ("text" in v) return v.text;
  const form = count !== undefined && new Intl.PluralRules(locale).select(count) === "one" ? v.one : v.other;
  return form;
}

export function translate<K extends string>(catalog: FeatureCatalog<K>, key: K, locale: LocaleCode | ShortLocale, vars?: MessageVars): string {
  const short = toShort(locale);
  const count = typeof vars?.count === "number" ? vars.count : undefined;
  const own = short === "en" ? "" : pick((catalog[short] as Partial<Record<K, TranslatedMessageValue>>)[key], toFull(short), count);
  // Missing or empty ml/hi text falls back to English, never to the raw key.
  const text = own.trim() ? own : pick((catalog.en as Partial<Record<K, EnMessageValue>>)[key], "en-IN", count);
  return interpolate(text || key, vars);
}

export function createT(locale: LocaleCode | ShortLocale, catalog: FeatureCatalog<MessageKey> = MESSAGES): TFunction {
  return (key, vars) => translate(catalog, key, locale, vars);
}

const toDate = (d: Date | string) => (typeof d === "string" ? new Date(d) : d);

export function formatDate(d: Date | string, locale: LocaleCode, timeZone?: string, opts?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale, { ...(opts ?? { dateStyle: "medium" }), timeZone }).format(toDate(d));
}

export function formatTime(d: Date | string, locale: LocaleCode, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone }).format(toDate(d));
}

export function formatDateTime(d: Date | string, locale: LocaleCode, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }).format(toDate(d));
}

export function formatNumber(n: number, locale: LocaleCode, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(locale, opts).format(n);
}
