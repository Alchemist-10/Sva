"use client";

import { useT } from "@/lib/i18n/context";
// The #25 emergency message, same text and action as RecordSymptom. Shown in
// place of everything else; nothing is saved and no question is asked.
export function UrgentHelp({ onBack }: { onBack: () => void }) {
  const t = useT();
  return (
    <div className="urgent" role="alert">
      <p className="urgent-message">{t("today.urgent.message")}</p>
      <p>
        <a className="button button-danger" href="tel:112">
          {t("today.urgent.call112")}
        </a>
      </p>
      <p className="hint">
        <span>{t("today.urgent.disclaimer")}</span>{" "}
        <span>{t("today.urgent.nothingSaved")}</span>
      </p>
      <button type="button" className="link-button" onClick={onBack}>
        {t("today.urgent.back")}
      </button>
    </div>
  );
}
