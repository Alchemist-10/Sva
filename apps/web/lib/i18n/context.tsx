"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { useProfiles } from "@/components/ProfileProvider";
import { createT, type TFunction } from "./t";
import type { LocaleCode } from "./types";

export type I18n = { locale: LocaleCode; t: TFunction; setOverrideLocale: (l: LocaleCode | null) => void };

const Ctx = createContext<I18n | null>(null);

// The override serves pre-profile UI (language choice before a profile exists) and isolated tests.
export function useLocaleState(overrideLocale?: LocaleCode): I18n {
  const { active } = useProfiles();
  const [override, setOverrideLocale] = useState<LocaleCode | null>(overrideLocale ?? null);
  const locale = override ?? active?.locale ?? "en-IN";
  const t = useMemo(() => createT(locale), [locale]);
  return useMemo(() => ({ locale, t, setOverrideLocale }), [locale, t]);
}

function Own({ overrideLocale, children }: { overrideLocale?: LocaleCode; children: React.ReactNode }) {
  return <Ctx value={useLocaleState(overrideLocale)}>{children}</Ctx>;
}

// Pass `value` when the mounting component already needs `t` itself (AppShell); otherwise the provider owns the state.
export function LocaleProvider({ value, overrideLocale, children }: { value?: I18n; overrideLocale?: LocaleCode; children: React.ReactNode }) {
  if (value) return <Ctx value={value}>{children}</Ctx>;
  return <Own overrideLocale={overrideLocale}>{children}</Own>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n must be used inside LocaleProvider");
  return v;
}

export const useLocale = (): LocaleCode => useI18n().locale;
export const useT = (): TFunction => useI18n().t;
