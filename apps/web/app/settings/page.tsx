import { ChevronRight, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AyuWelcome } from "@/components/AyuWelcome";
import { ExportProfile } from "@/components/ExportProfile";
import { InstallPrompt } from "@/components/InstallPrompt";
import { EmergencyCard } from "@/components/EmergencyCard";
import { ProfileSection } from "@/components/ProfileControls";
import { ServiceStatus } from "@/components/ServiceStatus";
import { PageHeader } from "@/components/shell/AppShell";
import { AccountSection } from "@/components/account/AccountSection";
import { LanguageSection } from "@/components/settings/LanguageSection";
import { CloudSpeechSection } from "./CloudSpeechSection";

export const metadata: Metadata = { title: "Settings · Sva" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Profile and settings" />
      <EmergencyCard />
      <div className="settings-grid">
        <div className="card glass">
          <h2 className="section-heading">Early access</h2>
          <p>Early access: do not rely on Sva for medical decisions.</p>
          <p className="hint">Use only made-up information. Sva has not been clinically validated.</p>
        </div>
        <div className="card glass">
          <LanguageSection />
        </div>
        <div className="card glass">
          <AccountSection />
        </div>
        <div className="card glass">
          <h2 className="section-heading">Family circle</h2>
          <p className="hint">Invite family to see your doses and follow-ups.</p>
          <Link href="/circle">Open family circle</Link>
        </div>
        <div className="card glass">
          <InstallPrompt />
        </div>
        <div className="card glass">
          <ProfileSection />
        </div>
        <div className="card glass">
          <AyuWelcome />
        </div>
        <div className="card glass">
          <ServiceStatus />
        </div>
        <CloudSpeechSection />
        <div className="card glass">
          <ExportProfile />
        </div>
        <Link href="/about" className="link-card glass">
          <span className="link-card-icon" aria-hidden="true">
            <Info size={20} strokeWidth={1.75} />
          </span>
          <span className="link-card-text">
            <span className="row-title">About Sva</span>
            <span className="row-meta">Who built this, and what it can and cannot do</span>
          </span>
          <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" className="link-card-chevron" />
        </Link>
      </div>
    </>
  );
}
