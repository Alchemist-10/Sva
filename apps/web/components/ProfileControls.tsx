"use client";

import { Check } from "lucide-react";
import { type LocaleCode } from "@/lib/db/profiles";
import { DeleteAndReset } from "./DeleteData";
import { useProfiles } from "./ProfileProvider";

const LANGUAGES: { code: LocaleCode; label: string; lang: string }[] = [
  { code: "en-IN", label: "English", lang: "en" },
  { code: "ml-IN", label: "മലയാളം", lang: "ml" },
  { code: "hi-IN", label: "हिन्दी", lang: "hi" },
];

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

export function ProfileSection() {
  const { status, profiles, active, error, openDemo, switchProfile, setLocale } = useProfiles();
  return (
    <section aria-labelledby="profile-heading">
      <h2 id="profile-heading" className="section-heading">
        Whose care
      </h2>
      {status === "loading" && <div className="skeleton skeleton-line" />}
      {status === "unavailable" && (
        <p className="notice" role="alert">
          This browser could not open local storage, so profiles cannot be saved. Try a normal (not private) window.
        </p>
      )}
      {status === "ready" && profiles.length === 0 && (
        <div className="actions">
          <button type="button" className="button button-primary" onClick={() => void openDemo()}>
            Open sample profiles
          </button>
        </div>
      )}
      {profiles.length > 0 && (
        <ul className="profile-list" aria-label="Profiles">
          {profiles.map((p) => {
            const on = p.id === active?.id;
            return (
              <li key={p.id}>
                <button type="button" className="profile-option" aria-pressed={on} onClick={() => !on && void switchProfile(p.id)}>
                  <span className="avatar" aria-hidden="true">
                    {initials(p.displayName)}
                  </span>
                  <span className="profile-option-text">
                    <span className="row-title">{p.displayName}</span>
                    <span className="row-meta">
                      {p.relation} · Sample profile
                    </span>
                  </span>
                  {on && <Check size={18} strokeWidth={2} aria-hidden="true" className="profile-check" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {active && (
        <>
          <h3 className="field-label language-label" id="language-label">
            Ayu&apos;s language for {active.displayName}
          </h3>
          <div className="segmented-control" role="radiogroup" aria-labelledby="language-label">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                role="radio"
                lang={l.lang}
                aria-checked={active.locale === l.code}
                className="segment-option"
                onClick={() => void setLocale(l.code)}
              >
                {l.label}
              </button>
            ))}
          </div>
          <p className="hint">
            Screen text is English for now. Time zone {active.timezone}. Saved on this device, not encrypted.
          </p>
        </>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <DeleteAndReset />
    </section>
  );
}
