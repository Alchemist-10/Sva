"use client";

import { ArrowRight, BookOpenCheck, Mic, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { type LocaleCode } from "@/lib/db/profiles";
import { useI18n } from "@/lib/i18n/context";
import { AyuAvatar } from "./ayu/AyuAvatar";
import { useProfiles } from "./ProfileProvider";
import { LANGUAGES } from "./settings/LanguageSection";

const STEPS = [
  { icon: Mic, title: "Record the visit", text: "With everyone's agreement, Ayu transcribes what the doctor said." },
  { icon: BookOpenCheck, title: "Check every detail", text: "Each instruction stays a proposal until you match it to the prescription." },
  { icon: ShieldCheck, title: "Follow your day", text: "Verified medicines become a calm daily plan, kept only on this device." },
];

// Pages that need a profile show the welcome until the sample profiles exist.
export function Onboarding({ children }: { children: React.ReactNode }) {
  const { status, profiles, active, openDemo, error } = useProfiles();
  const { locale, t, setOverrideLocale } = useI18n();
  // Ayu's voice follows the screen language until the visitor picks a different one.
  const [voice, setVoice] = useState<LocaleCode | null>(null);
  const voiceLocale = voice ?? locale;

  if (status === "loading")
    return (
      <div className="card glass loading-card" aria-busy="true" aria-label="Loading">
        <AyuAvatar state="thinking" size={64} />
        <div className="skeleton skeleton-line" style={{ width: "40%" }} />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line" style={{ width: "70%" }} />
      </div>
    );
  if (status === "unavailable")
    return (
      <p className="notice" role="alert">
        This browser could not open local storage, so profiles cannot be saved. Try a normal (not private) window.
      </p>
    );
  if (profiles.length > 0 && active) return <>{children}</>;

  return (
    <section className="welcome glass-strong" aria-labelledby="welcome-heading">
      <div className="welcome-ayu">
        <AyuAvatar state="happy" size={120} label="Ayu, Sva's voice companion, an axolotl" />
      </div>
      <p className="eyebrow">Sva and Ayu</p>
      <h2 id="welcome-heading" className="welcome-heading">
        Your health, in your words.
      </h2>
      <p className="welcome-lead">Turn your doctor&apos;s spoken instructions into a care plan you can follow. Sva keeps your records on this device. The sample people are fictional.</p>
      <ol className="welcome-steps">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="welcome-step">
            <span className="welcome-step-icon" aria-hidden="true">
              <Icon size={20} strokeWidth={1.75} />
            </span>
            <span className="welcome-step-num">{i + 1}</span>
            <span className="row-title">{title}</span>
            <span className="row-meta">{text}</span>
          </li>
        ))}
      </ol>
      {profiles.length === 0 && (
        <div>
          <fieldset className="field">
            <legend className="field-label">{t("language.screen")}</legend>
            {LANGUAGES.map((l) => (
              <label key={l.code} className="choice" lang={l.lang}>
                <input type="radio" name="onboarding-screen-language" value={l.code} checked={locale === l.code} onChange={() => setOverrideLocale(l.code)} />
                <span>{l.label}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="field">
            <legend className="field-label">{t("language.voice")}</legend>
            {LANGUAGES.map((l) => (
              <label key={l.code} className="choice" lang={l.lang}>
                <input type="radio" name="onboarding-voice-language" value={l.code} checked={voiceLocale === l.code} onChange={() => setVoice(l.code)} />
                <span>{l.label}</span>
              </label>
            ))}
          </fieldset>
        </div>
      )}
      <div className="actions">
        {profiles.length === 0 ? (
          <button
            type="button"
            className="button button-primary button-large"
            onClick={() => {
              // The pre-profile override is dropped once the saved profile carries the same language.
              // An untouched voice choice is not saved, so it keeps following the screen language.
              // The override is cleared only once the profile is saved; a failed save keeps the choice.
              void openDemo({ locale, voiceLocale: voice ?? undefined }).then((ok) => {
                if (ok) setOverrideLocale(null);
              });
            }}
          >
            Meet the sample profiles
            <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : (
          <Link href="/settings" className="button button-primary button-large">
            Choose a profile
            <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )}
      </div>
      <p className="hint">Early access: do not rely on Sva for medical decisions. No account needed.</p>
      <p className="hint">
        <Link href="/account">{t("account.onboardingLink")}</Link>
      </p>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
