"use client";
import { NextFollowUp } from "@/components/FollowUps";
import { EmergencyCardShortcut } from "@/components/EmergencyCard";
import { OfflineShellStatus } from "@/components/OfflineShellStatus";
import { Onboarding } from "@/components/Onboarding";
import { RecordMeasurement } from "@/components/RecordMeasurement";
import { RecordSymptom } from "@/components/RecordSymptom";
import { SinceYesterday } from "@/components/SinceYesterday";
import { PageHeader } from "@/components/shell/AppShell";
import { TodayDate } from "@/components/TodayDate";
import { TodayDoses } from "@/components/TodayDoses";
import { TodayMeasurements } from "@/components/TodayMeasurements";
import { TodayNotes } from "@/components/TodayNotes";
import { CircleSlot } from "@/components/today/slots/CircleSlot";
import { SosSlot } from "@/components/today/slots/SosSlot";
import { useT } from "@/lib/i18n/context";

export default function TodayPage() {
  const t = useT();
  return (
    <>
      <PageHeader eyebrow={<TodayDate />} title={t("today.title")} />
      <CircleSlot />
      <OfflineShellStatus />
      <Onboarding>
        <SosSlot />
        <EmergencyCardShortcut />
        <div className="split">
          <section
            className="card glass day-sheet"
            aria-label={t("today.page.yourDay")}
          >
            <SinceYesterday />
            <TodayDoses />
            <TodayNotes />
          </section>
          <div className="stack">
            <section
              className="card glass"
              aria-label={t("today.page.comingUp")}
            >
              <NextFollowUp />
              <TodayMeasurements />
            </section>
            <section
              className="card glass"
              aria-label={t("today.page.measurements")}
            >
              <RecordMeasurement />
            </section>
            <section
              className="card glass"
              aria-label={t("today.page.symptoms")}
            >
              <RecordSymptom />
            </section>
          </div>
        </div>
      </Onboarding>
    </>
  );
}
