"use client";

import "@/lib/zodConfig";
import { AudioLines, CalendarDays, History, House, Info, Mic, Pill, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useReturnFocus } from "@/lib/a11y/focusReturn";
import { useCapability } from "@/lib/status/useCapability";
import { AskAyu } from "../ayu/AskAyu";
import { useProfiles, useSession } from "../ProfileProvider";

const NAV = [
  { href: "/", label: "Today", icon: House },
  { href: "/medicines", label: "Medicines", icon: Pill },
  { href: "/appointments", label: "Visits", icon: CalendarDays },
  { href: "/history", label: "History", icon: History },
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
  return (
    <Link href="/" className="wordmark" aria-label="Sva, Today">
      sva<span className="wordmark-dot" aria-hidden="true">.</span>
    </Link>
  );
}

function ProfileButton() {
  const { active, status } = useProfiles();
  const label = active ? active.displayName : status === "loading" ? "Loading" : "Profiles";
  return (
    <Link href="/settings" className="profile-button" aria-label={`Profile and settings, ${label}`}>
      <span className="avatar" aria-hidden="true">
        {active ? initials(active.displayName) : <Settings size={16} strokeWidth={1.75} />}
      </span>
      <span className="profile-button-name">{label}</span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "/";
  const { active } = useProfiles();
  const session = useSession();
  const cap = useCapability();
  const [ayuOpen, setAyuOpen] = useState(false);
  useReturnFocus(ayuOpen && !!active);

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
      aria-label="Talk to Ayu"
      aria-expanded={ayuOpen}
      aria-controls="ayu-sheet"
      onClick={() => setAyuOpen((o) => !o)}
    >
      <AudioLines size={18} strokeWidth={1.75} aria-hidden="true" />
      <span>Talk to Ayu</span>
    </button>
  );

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <div className="ambient" aria-hidden="true" />
      <aside className="sidebar glass" aria-label="Main">
        <Wordmark />
        <nav className="side-nav">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="nav-item" aria-current={isActive(path, href) ? "page" : undefined}>
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="side-actions">
          <Link href="/consultation" className="button button-primary button-block" aria-current={path.startsWith("/consultation") ? "page" : undefined}>
            <Mic size={18} strokeWidth={1.75} aria-hidden="true" />
            Record consultation
          </Link>
          {ayuButton("button button-glass button-block")}
        </div>
        <div className="side-foot">
          <ProfileButton />
          <Link href="/about" className="nav-item nav-item-small" aria-current={path.startsWith("/about") ? "page" : undefined}>
            <Info size={16} strokeWidth={1.75} aria-hidden="true" />
            About Sva
          </Link>
          <span className="demo-tag">Demo · fictional records</span>
        </div>
      </aside>

      <header className="mobile-bar glass">
        <Wordmark />
        <span className="demo-tag">Demo</span>
        <span className="spacer" />
        {ayuButton("icon-button")}
        <ProfileButton />
      </header>

      <main className="content" id="main" tabIndex={-1}>
        {children}
      </main>

      <nav className="tab-bar glass" aria-label="Main">
        {NAV.slice(0, 2).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="tab" aria-current={isActive(path, href) ? "page" : undefined}>
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
        <Link href="/consultation" className="tab-record" aria-label="Record consultation">
          <Mic size={22} strokeWidth={1.75} aria-hidden="true" />
        </Link>
        {NAV.slice(2).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="tab" aria-current={isActive(path, href) ? "page" : undefined}>
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>

      {ayuOpen && active && (
        <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && setAyuOpen(false)}>
          <div id="ayu-sheet" className="sheet glass-strong" role="dialog" aria-modal="true" aria-label="Talk to Ayu">
            {/* Keyed by session and language: a profile switch remounts the panel, which stops capture, requests and speech. */}
            <AskAyu key={`${session.id}:${active.locale}`} sttReady={cap.stt} ttsReady={cap.tts} onClose={() => setAyuOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}

export function PageHeader({ eyebrow, title, children }: { eyebrow?: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow}
        <h1 className="page-heading">{title}</h1>
      </div>
      {children && <div className="page-head-actions">{children}</div>}
    </div>
  );
}
