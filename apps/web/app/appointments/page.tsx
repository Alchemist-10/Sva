import type { Metadata } from "next";
import { VisitsTimeline } from "@/components/FollowUps";
import { Onboarding } from "@/components/Onboarding";
import { VisitsHeader } from "@/components/VisitPreparation";

export const metadata: Metadata = { title: "Visits · Sva" };

export default function AppointmentsPage() {
  return (
    <>
      <VisitsHeader />
      <Onboarding>
        <VisitsTimeline />
      </Onboarding>
    </>
  );
}
