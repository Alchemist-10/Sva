import type { Metadata } from "next";
import { PreVisitSummary } from "@/components/PreVisitSummary";
import { PageHeader } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Pre-visit summary · Sva" };

export default function SummaryPage() {
  return (
    <>
      <div className="no-print">
        <PageHeader title="Pre-visit summary" />
        <p className="hint">A copy of saved records for a visit, with no advice or interpretation.</p>
      </div>
      <div className="card glass print-plain">
        <PreVisitSummary />
      </div>
    </>
  );
}
