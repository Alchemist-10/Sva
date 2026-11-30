import type { Metadata } from "next";
import { AppointmentList } from "@/components/FollowUps";
import { Onboarding } from "@/components/Onboarding";
import { PageHeader } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Visits · Sva" };

export default function AppointmentsPage() {
  return (
    <>
      <PageHeader title="Visits" />
      <Onboarding>
        <p className="hint">Reminders from consultation notes. Sva does not book appointments.</p>
        <div className="card glass">
          <AppointmentList />
        </div>
      </Onboarding>
    </>
  );
}
