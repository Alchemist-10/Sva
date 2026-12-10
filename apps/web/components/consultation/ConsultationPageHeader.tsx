"use client";

import { PageHeader } from "@/components/shell/AppShell";
import { useT } from "@/lib/i18n/context";

export function ConsultationPageHeader() {
  const t = useT();
  return <PageHeader title={t("consultation.title")} />;
}
