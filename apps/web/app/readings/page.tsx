import type { Metadata } from "next";
import { Onboarding } from "@/components/Onboarding";
import { ReadingsHeader, ReadingsView } from "@/components/readings/ReadingsView";

export const metadata: Metadata = { title: "Readings · Sva" };

export default function ReadingsPage() {
  return (
    <>
      <ReadingsHeader />
      <Onboarding>
        <ReadingsView />
      </Onboarding>
    </>
  );
}
