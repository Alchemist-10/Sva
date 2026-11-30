import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Onboarding } from "@/components/Onboarding";
import { PageHeader } from "@/components/shell/AppShell";
import { TodayMedications } from "@/components/TodayMedications";

export const metadata: Metadata = { title: "Medicines · Sva" };

export default function MedicinesPage() {
  return (
    <>
      <PageHeader title="Medicines">
        <Link href="/consultation" className="button button-glass">
          <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
          From a consultation
        </Link>
      </PageHeader>
      <Onboarding>
        <section className="card glass" aria-label="Verified medicines">
          <TodayMedications />
        </section>
        <p className="hint">Only medicines you verified against a prescription or with your clinician appear here.</p>
      </Onboarding>
    </>
  );
}
