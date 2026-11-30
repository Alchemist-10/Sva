import type { Metadata } from "next";
import { ConsultationWorkspace } from "@/components/consultation/ConsultationWorkspace";
import { PageHeader } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Consultation · Sva" };

export default function ConsultationPage() {
  return (
    <>
      <PageHeader title="Consultation" />
      <ConsultationWorkspace />
    </>
  );
}
