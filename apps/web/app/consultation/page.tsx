import type { Metadata } from "next";
import Link from "next/link";
import { ConsultationWorkspace } from "@/components/consultation/ConsultationWorkspace";
import { ProfileSwitcher } from "@/components/ProfileControls";

export const metadata: Metadata = { title: "Consultation · Sva" };

export default function ConsultationPage() {
  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/" className="wordmark" aria-label="Sva, back to Today">
          sva<span className="wordmark-dot" aria-hidden="true">.</span>
        </Link>
        <ProfileSwitcher />
      </header>
      <main>
        <h1 className="page-heading">Consultation</h1>
        <p className="notice">
          <strong>Demo prototype.</strong> Uses fictional records only. Not for real medical decisions.
        </p>
        <ConsultationWorkspace />
      </main>
    </div>
  );
}
