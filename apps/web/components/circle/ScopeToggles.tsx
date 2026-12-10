"use client";

import type { CareScope } from "@sva/contracts";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n/messages";

// Labels are whole catalog keys, so every language can reorder the words in a label.
export const SCOPE_KEY: Record<CareScope, MessageKey> = {
  view_summary: "circle.scope.view_summary",
  view_adherence: "circle.scope.view_adherence",
  receive_sos: "circle.scope.receive_sos",
  receive_missed_dose: "circle.scope.receive_dose_alert",
  manage_reminders: "circle.scope.manage_reminders",
  edit_emergency_card: "circle.scope.edit_emergency_card",
};

// The toggles offered on this screen. Scopes a link already has outside this list still display.
export const TOGGLE_SCOPES: CareScope[] = ["view_summary", "view_adherence", "receive_sos", "receive_missed_dose", "edit_emergency_card"];

// Sharing starts with the everyday views and alerts on; changing the emergency card is opt-in.
export const DEFAULT_SCOPES: CareScope[] = ["view_summary", "view_adherence", "receive_sos", "receive_missed_dose"];

type Props = {
  idPrefix: string;
  value: CareScope[];
  onChange: (next: CareScope[]) => void;
};

export function ScopeToggles({ idPrefix, value, onChange }: Props) {
  const t = useT();
  const toggle = (scope: CareScope, on: boolean) => {
    onChange(on ? [...value, scope] : value.filter((s) => s !== scope));
  };
  return (
    <fieldset className="field">
      <legend className="field-label">{t("circle.scopes.heading")}</legend>
      {TOGGLE_SCOPES.map((scope) => (
        <label key={scope} className="choice">
          <input
            type="checkbox"
            id={`${idPrefix}-${scope}`}
            checked={value.includes(scope)}
            onChange={(e) => toggle(scope, e.target.checked)}
          />
          <span>{t(SCOPE_KEY[scope])}</span>
        </label>
      ))}
    </fieldset>
  );
}
