"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { AdherenceStrip } from "@/components/AdherenceStrip";
import { Onboarding } from "@/components/Onboarding";
import { PageHeader } from "@/components/shell/AppShell";
import { TodayMedications } from "@/components/TodayMedications";
import { useT } from "@/lib/i18n/context";

export function MedicinesView() {
  const t = useT();
  return (
    <>
      <PageHeader title={t("today.medicines.title")}>
        <Link href="/consultation" className="button button-glass">
          <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
          {t("today.medicines.fromConsultation")}
        </Link>
      </PageHeader>
      <Onboarding>
        <section className="card glass" aria-label={t("today.medicines.section")}>
          <TodayMedications />
        </section>
        <section className="card glass" aria-label={t("adherence.heading")}>
          <AdherenceStrip />
        </section>
        <p className="hint">{t("today.medicines.hint")}</p>
      </Onboarding>
    </>
  );
}
