import type { Metadata } from "next";
import { ConsultationPageHeader } from "@/components/consultation/ConsultationPageHeader";
import { ConsultationWorkspace } from "@/components/consultation/ConsultationWorkspace";

export const metadata: Metadata = { title: "Consultation · Sva" };

export default function ConsultationPage() {
  return (
    <>
      <ConsultationPageHeader />
      <ConsultationWorkspace />
    </>
  );
}
