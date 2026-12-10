import type { Metadata } from "next";
import { Suspense } from "react";
import { PersonHeader, PersonSummary } from "@/components/circle/PersonSummary";

export const metadata: Metadata = { title: "Care summary · Sva" };

// The person id is a query parameter, not a path segment, because the export is static.
export default function PersonPage() {
  return (
    <>
      <PersonHeader />
      <Suspense fallback={null}>
        <PersonSummary />
      </Suspense>
    </>
  );
}
