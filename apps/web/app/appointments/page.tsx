import type { Metadata } from "next";
import { VisitsTimeline } from "@/components/FollowUps";
import { Onboarding } from "@/components/Onboarding";
import { PageHeader } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Visits · Sva" };

export default function AppointmentsPage() {
  return (
    <>
      <PageHeader title="Visits" />
      <Onboarding>
        <VisitsTimeline />
      </Onboarding>
    </>
  );
}
