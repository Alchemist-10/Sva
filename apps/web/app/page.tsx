import Link from "next/link";
import { AyuWelcome } from "@/components/AyuWelcome";
import { ExportProfile } from "@/components/ExportProfile";
import { NextFollowUp } from "@/components/FollowUps";
import { ProfileSection, ProfileSwitcher } from "@/components/ProfileControls";
import { RecordSymptom } from "@/components/RecordSymptom";
import { RecordMeasurement } from "@/components/RecordMeasurement";
import { ServiceStatus } from "@/components/ServiceStatus";
import { TodayDate } from "@/components/TodayDate";
import { TodayDoses } from "@/components/TodayDoses";
import { TodayMeasurements } from "@/components/TodayMeasurements";
import { TodayMedications } from "@/components/TodayMedications";
import { TodayNotes } from "@/components/TodayNotes";

export default function TodayPage() {
  return (
    <div className="shell">
      <header className="topbar">
        <p className="wordmark" aria-label="Sva">
          sva<span className="wordmark-dot" aria-hidden="true">.</span>
        </p>
        <ProfileSwitcher />
      </header>
      <main>
        <TodayDate />
        <h1 className="page-heading">Today</h1>
        <p className="notice">
          <strong>Demo prototype.</strong> Uses fictional records only. Not for real medical decisions.
        </p>
        <section className="section" aria-labelledby="plan-heading">
          <h2 id="plan-heading" className="section-heading">
            Your care plan
          </h2>
          <TodayDoses />
          <TodayMedications />
          <TodayMeasurements />
          <RecordMeasurement />
          <NextFollowUp />
          <TodayNotes />
          <RecordSymptom />
          <p className="hint">
            <Link href="/consultation">Type a transcript or open a demo consultation</Link> · <Link href="/appointments">Appointments</Link> ·{" "}
            <Link href="/summary">Pre-visit summary</Link>
          </p>
        </section>
        <ProfileSection />
        <ExportProfile />
        <AyuWelcome />
        <ServiceStatus />
      </main>
    </div>
  );
}
