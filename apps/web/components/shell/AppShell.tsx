"use client";

import "@/lib/zodConfig";
import { AudioLines, CalendarDays, History, House, Info, Mic, Pill, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useReturnFocus } from "@/lib/a11y/focusReturn";
import { LocaleProvider, useLocaleState, useT } from "@/lib/i18n/context";
import { useCapability } from "@/lib/status/useCapability";
import { AskAyu } from "../ayu/AskAyu";
import { useProfiles, useSession } from "../ProfileProvider";
import { SharingSync } from "@/components/circle/SharingSync";

const NAV = [
  { href: "/", label: "shell.nav.today", icon: House },
  { href: "/medicines", label: "shell.nav.medicines", icon: Pill },
  { href: "/appointments", label: "shell.nav.visits", icon: CalendarDays },
  { href: "/history", label: "shell.nav.history", icon: History },
] as const;

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

function Wordmark() {
  const t = useT();
  return (
    <Link href="/" className="wordmark" aria-label={t("shell.wordmark.aria")}>
      sva<span className="wordmark-dot" aria-hidden="true">.</span>
    </Link>
  );
}

function ProfileButton() {
  const { active, status } = useProfiles();
  const t = useT();
  const label = active ? active.displayName : status === "loading" ? t("shell.profile.loading") : t("shell.profile.default");
  return (
    <Link href="/settings" className="profile-button" aria-label={t("shell.profile.aria", { name: label })}>
      <span className="avatar" aria-hidden="true">
        {active ? initials(active.displayName) : <Settings size={16} strokeWidth={1.75} />}
      </span>
      <span className="profile-button-name">{label}</span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "/";
  const { active, voiceLocale } = useProfiles();
  const session = useSession();
  const cap = useCapability();
  const [ayuOpen, setAyuOpen] = useState(false);
  const i18n = useLocaleState();
  const { t } = i18n;
  useReturnFocus(ayuOpen && !!active);

  // html lang follows the screen language, including the onboarding override, not the saved profile alone.
  useEffect(() => {
    document.documentElement.lang = i18n.locale;
  }, [i18n.locale]);

  useEffect(() => {
    if (!ayuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAyuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ayuOpen]);

  const ayuButton = (cls: string) => (
    <button
      type="button"
      className={cls}
      disabled={!active}
      aria-label={t("shell.ayu.talk")}
      aria-expanded={ayuOpen}
      aria-controls="ayu-sheet"
      onClick={() => setAyuOpen((o) => !o)}
    >
      <AudioLines size={18} strokeWidth={1.75} aria-hidden="true" />
      <span>{t("shell.ayu.talk")}</span>
    </button>
  );

  return (
    <LocaleProvider value={i18n}>
    <div className="app">
      <a href="#main" className="skip-link">
        {t("shell.skipLink")}
      </a>
      <div className="ambient" aria-hidden="true" />
      <aside className="sidebar glass" aria-label={t("shell.nav.ariaMain")}>
        <Wordmark />
        <nav className="side-nav">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="nav-item" aria-current={isActive(path, href) ? "page" : undefined}>
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              {t(label)}
            </Link>
          ))}
        </nav>
        <div className="side-actions">
          <Link href="/consultation" className="button button-primary button-block" aria-current={path.startsWith("/consultation") ? "page" : undefined}>
            <Mic size={18} strokeWidth={1.75} aria-hidden="true" />
            {t("shell.nav.record")}
          </Link>
          {ayuButton("button button-glass button-block")}
        </div>
        <div className="side-foot">
          <ProfileButton />
          <Link href="/about" className="nav-item nav-item-small" aria-current={path.startsWith("/about") ? "page" : undefined}>
            <Info size={16} strokeWidth={1.75} aria-hidden="true" />
            {t("shell.nav.about")}
          </Link>
          <span className="demo-tag">{t("shell.badge.earlyAccessFull")}</span>
        </div>
      </aside>

      <header className="mobile-bar glass">
        <Wordmark />
        <span className="demo-tag">{t("shell.badge.earlyAccessShort")}</span>
        <span className="spacer" />
        {ayuButton("icon-button")}
        <ProfileButton />
      </header>

      <main className="content" id="main" tabIndex={-1}>
        {children}
      </main>
      <SharingSync />

      <nav className="tab-bar glass" aria-label={t("shell.nav.ariaMain")}>
        {NAV.slice(0, 2).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="tab" aria-current={isActive(path, href) ? "page" : undefined}>
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{t(label)}</span>
          </Link>
        ))}
        <Link href="/consultation" className="tab-record" aria-label={t("shell.nav.record")}>
          <Mic size={22} strokeWidth={1.75} aria-hidden="true" />
        </Link>
        {NAV.slice(2).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="tab" aria-current={isActive(path, href) ? "page" : undefined}>
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{t(label)}</span>
          </Link>
        ))}
      </nav>

      {ayuOpen && active && (
        <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && setAyuOpen(false)}>
          <div id="ayu-sheet" className="sheet glass-strong" role="dialog" aria-modal="true" aria-label={t("shell.ayu.sheetAria")}>
            {/* Keyed by session and language: a profile switch remounts the panel, which stops capture, requests and speech. */}
            <AskAyu key={`${session.id}:${active.locale}:${voiceLocale}`} sttReady={cap.stt} ttsReady={cap.tts} onClose={() => setAyuOpen(false)} />
          </div>
        </div>
      )}
    </div>
    </LocaleProvider>
  );
}

export function PageHeader({
  eyebrow,
  title,
  children,
  headingRef,
}: {
  eyebrow?: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  headingRef?: React.Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="page-head">
      <div>
        {eyebrow}
        <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="page-heading">
          {title}
        </h1>
      </div>
      {children && <div className="page-head-actions">{children}</div>}
    </div>
  );
}
