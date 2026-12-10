export type LocaleCode = "en-IN" | "ml-IN" | "hi-IN";
export type ShortLocale = "en" | "ml" | "hi";

export type PluralForms = { one: string; other: string };
export type EnMessageValue = string | PluralForms;
export type TranslatedMessageValue = { text: string; reviewed: boolean } | { one: string; other: string; reviewed: boolean };

// Record<K, ...> on every locale makes a key missing from ml or hi (or a missing `reviewed`) a type error.
export type FeatureCatalog<K extends string> = {
  en: Record<K, EnMessageValue>;
  ml: Record<K, TranslatedMessageValue>;
  hi: Record<K, TranslatedMessageValue>;
};

export type MessageVars = Record<string, string | number>;
