import type { Metadata } from "next";
import Link from "next/link";
import { AppointmentList } from "@/components/FollowUps";
import { ProfileSwitcher } from "@/components/ProfileControls";

export const metadata: Metadata = { title: "Appointments · Sva" };

export default function AppointmentsPage() {
  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/" className="wordmark" aria-label="Sva, back to Today">
          sva<span className="wordmark-dot" aria-hidden="true">.</span>
        </Link>
        <ProfileSwitcher />
      </header>
      <main>
        <h1 className="page-heading">Appointments</h1>
        <p className="notice">
          <strong>Demo prototype.</strong> These are reminders from consultation notes. Sva does not book appointments.
        </p>
        <AppointmentList />
      </main>
    </div>
  );
}
