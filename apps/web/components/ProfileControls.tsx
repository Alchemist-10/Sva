"use client";

import { type LocaleCode } from "@/lib/db/profiles";
import { DeleteAndReset } from "./DeleteData";
import { useProfiles } from "./ProfileProvider";

const LANGUAGES: { code: LocaleCode; label: string; lang: string }[] = [
  { code: "en-IN", label: "English", lang: "en" },
  { code: "ml-IN", label: "മലയാളം", lang: "ml" },
  { code: "hi-IN", label: "हिन्दी", lang: "hi" },
];

export function ProfileSwitcher() {
  const { status, profiles, active, switchProfile } = useProfiles();
  if (status === "loading") return <span className="profile-chip">Loading profiles</span>;
  if (status === "unavailable") return <span className="profile-chip">Local storage unavailable</span>;
  if (profiles.length === 0) return <span className="profile-chip">No profile selected</span>;
  return (
    <div className="profile-switch">
      <label htmlFor="profile-select" className="profile-label">
        Profile
      </label>
      <select
        id="profile-select"
        className="select"
        value={active?.id ?? ""}
        onChange={(e) => void switchProfile(e.target.value)}
      >
        {!active && (
          <option value="" disabled>
            Choose a profile
          </option>
        )}
        {profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {p.displayName} · Demo
          </option>
        ))}
      </select>
    </div>
  );
}

export function ProfileSection() {
  const { status, profiles, active, error, openDemo, setLocale } = useProfiles();
  return (
    <section className="section" aria-labelledby="profile-heading">
      <h2 id="profile-heading" className="section-heading">
        Profile
      </h2>
      {status === "unavailable" && (
        <p className="notice" role="alert">
          This browser could not open local storage, so profiles cannot be saved. Try a normal (not private) window.
        </p>
      )}
      {status === "ready" && profiles.length === 0 && (
        <>
          <p className="empty">No profile yet. Open the fictional demo profiles to start.</p>
          <div className="actions">
            <button type="button" className="button button-primary" onClick={() => void openDemo()}>
              Open demo profiles
            </button>
          </div>
        </>
      )}
      {status === "ready" && profiles.length > 0 && !active && <p className="hint">Choose a profile at the top of the page.</p>}
      {active && (
        <ul className="rows">
          <li className="row">
            <span className="row-title">{active.displayName}</span>
            <span className="state">Demo profile</span>
            <span className="row-meta">
              {active.relation} · Time zone {active.timezone} · Saved on this device, not encrypted
            </span>
          </li>
          <li className="row">
            <label htmlFor="language-select" className="row-title">
              Language
            </label>
            <select
              id="language-select"
              className="select"
              value={active.locale}
              onChange={(e) => void setLocale(e.target.value as LocaleCode)}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} lang={l.lang}>
                  {l.label}
                </option>
              ))}
            </select>
            <span className="row-meta">Screen text is English for now; Ayu will use this language when voice is ready.</span>
          </li>
        </ul>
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
