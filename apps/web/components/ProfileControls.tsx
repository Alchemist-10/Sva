"use client";

import { Check } from "lucide-react";
import { DeleteAndReset } from "./DeleteData";
import { useProfiles } from "./ProfileProvider";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

export function ProfileSection() {
  const { status, profiles, active, error, openDemo, switchProfile } = useProfiles();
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
        <p className="hint">
          Time zone {active.timezone}. Saved on this device, not encrypted.
        </p>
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
