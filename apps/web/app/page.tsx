import { NextFollowUp } from "@/components/FollowUps";
import { EmergencyCardShortcut } from "@/components/EmergencyCard";
import { OfflineShellStatus } from "@/components/OfflineShellStatus";
import { Onboarding } from "@/components/Onboarding";
import { RecordMeasurement } from "@/components/RecordMeasurement";
import { RecordSymptom } from "@/components/RecordSymptom";
import { PageHeader } from "@/components/shell/AppShell";
import { TodayDate } from "@/components/TodayDate";
import { TodayDoses } from "@/components/TodayDoses";
import { TodayMeasurements } from "@/components/TodayMeasurements";
import { TodayNotes } from "@/components/TodayNotes";

export default function TodayPage() {
  return (
    <>
      <PageHeader eyebrow={<TodayDate />} title="Today" />
      <OfflineShellStatus />
      <Onboarding>
        <EmergencyCardShortcut />
        <div className="split">
          <section className="card glass day-sheet" aria-label="Your day">
            <TodayDoses />
            <TodayNotes />
          </section>
          <div className="stack">
            <section className="card glass" aria-label="Coming up">
              <NextFollowUp />
              <TodayMeasurements />
            </section>
            <section className="card glass" aria-label="Measurements">
              <RecordMeasurement />
            </section>
            <section className="card glass" aria-label="Symptoms">
              <RecordSymptom />
            </section>
          </div>
        </div>
      </Onboarding>
    </>
  );
}
