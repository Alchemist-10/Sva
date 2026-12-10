"use client";

import { voiceLocaleFor, useProfiles } from "@/components/ProfileProvider";
import { type LocaleCode } from "@/lib/db/profiles";
import { useT } from "@/lib/i18n/context";

// Endonyms are names, not translations; each keeps its own script and lang.
export const LANGUAGES: { code: LocaleCode; label: string; lang: string }[] = [
  { code: "en-IN", label: "English", lang: "en" },
  { code: "ml-IN", label: "മലയാളം", lang: "ml" },
  { code: "hi-IN", label: "हिन्दी", lang: "hi" },
];

export function LanguageSection() {
  const t = useT();
  const { active, setLocale, setVoiceLocale } = useProfiles();
  if (!active) return null;
  const voice = voiceLocaleFor(active);
  return (
    <section aria-labelledby="language-heading">
      <h2 id="language-heading" className="section-heading">
        {t("language.heading")}
      </h2>
      <fieldset className="field">
        <legend className="field-label">{t("language.screen")}</legend>
        {LANGUAGES.map((l) => (
          <label key={l.code} className="choice" lang={l.lang}>
            <input type="radio" name="screen-language" value={l.code} checked={active.locale === l.code} onChange={() => void setLocale(l.code)} />
            <span>{l.label}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="field">
        <legend className="field-label">{t("language.voice")}</legend>
        {LANGUAGES.map((l) => (
          <label key={l.code} className="choice" lang={l.lang}>
            <input type="radio" name="voice-language" value={l.code} checked={voice === l.code} onChange={() => void setVoiceLocale(l.code)} />
            <span>{l.label}</span>
          </label>
        ))}
      </fieldset>
      <p className="hint">{t("language.voiceHint")}</p>
    </section>
  );
}
