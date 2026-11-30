import type { Metadata } from "next";
import Link from "next/link";
import { PreVisitSummary } from "@/components/PreVisitSummary";
import { ProfileSwitcher } from "@/components/ProfileControls";

export const metadata: Metadata = { title: "Pre-visit summary · Sva" };

export default function SummaryPage() {
  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/" className="wordmark" aria-label="Sva, back to Today">
          sva<span className="wordmark-dot" aria-hidden="true">.</span>
        </Link>
        <ProfileSwitcher />
      </header>
      <main>
        <h1 className="page-heading no-print">Pre-visit summary</h1>
        <p className="notice no-print">
          <strong>Demo prototype.</strong> Fictional records only. A copy of saved records for a visit, with no advice or interpretation.
        </p>
        <PreVisitSummary />
      </main>
    </div>
  );
}
