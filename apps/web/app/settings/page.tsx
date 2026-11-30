import type { Metadata } from "next";
import { AyuWelcome } from "@/components/AyuWelcome";
import { ExportProfile } from "@/components/ExportProfile";
import { ProfileSection } from "@/components/ProfileControls";
import { ServiceStatus } from "@/components/ServiceStatus";
import { PageHeader } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Settings · Sva" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Profile and settings" />
      <div className="settings-grid">
        <div className="card glass">
          <ProfileSection />
        </div>
        <div className="card glass">
          <AyuWelcome />
        </div>
        <div className="card glass">
          <ServiceStatus />
        </div>
        <div className="card glass">
          <ExportProfile />
        </div>
      </div>
    </>
  );
}
