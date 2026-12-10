"use client";

import type { CareScope } from "@sva/contracts";
import { useState } from "react";
import type { CareLink } from "@/lib/account/circle";
import { useLocale, useT } from "@/lib/i18n/context";
import { formatDate } from "@/lib/i18n/t";
import { ScopeToggles, SCOPE_KEY } from "./ScopeToggles";

type Props = {
  links: CareLink[];
  timezone: string;
  busy: boolean;
  onSave: (linkId: string, scopes: CareScope[]) => void;
  onRemove: (linkId: string) => void;
};

// Changing scopes and removing access are both inline, so the list keeps its place on phones.
export function LinkList({ links, timezone, busy, onSave, onRemove }: Props) {
  const t = useT();
  const locale = useLocale();
  const [editing, setEditing] = useState<{ linkId: string; scopes: CareScope[] } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const active = links.filter((l) => l.status === "active");
  const removed = links.filter((l) => l.status === "revoked");

  const scopeList = (scopes: CareScope[]) => new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(scopes.map((s) => t(SCOPE_KEY[s])));

  return (
    <>
      {active.length === 0 ? (
        <p className="empty">{t("circle.links.empty")}</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
          {active.map((l) => {
            const name = l.granteeName ?? t("circle.links.unnamed");
            const isEditing = editing?.linkId === l.id;
            return (
              <li key={l.id} className="card glass">
                <p className="row-title">{name}</p>
                <p className="hint">{t("circle.links.joined", { date: formatDate(l.createdAt, locale, timezone, { day: "numeric", month: "short", year: "numeric" }) })}</p>
                {isEditing ? (
                  <>
                    <ScopeToggles idPrefix={`edit-${l.id}`} value={editing.scopes} onChange={(scopes) => setEditing({ linkId: l.id, scopes })} />
                    <div className="actions">
                      <button
                        type="button"
                        className="button button-primary"
                        disabled={busy || editing.scopes.length === 0}
                        onClick={() => {
                          onSave(l.id, editing.scopes);
                          setEditing(null);
                        }}
                      >
                        {t("circle.links.saveScopes")}
                      </button>
                      <button type="button" className="button button-ghost" onClick={() => setEditing(null)}>
                        {t("circle.cancel")}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="hint">{t("circle.links.sees", { scopes: scopeList(l.scopes) })}</p>
                    {confirming === l.id ? (
                      <div className="actions">
                        <p className="notice" role="alert">
                          {t("circle.links.confirmRemove", { name })}
                        </p>
                        <button
                          type="button"
                          className="button button-danger"
                          disabled={busy}
                          onClick={() => {
                            setConfirming(null);
                            onRemove(l.id);
                          }}
                        >
                          {t("circle.links.confirmRemoveAction")}
                        </button>
                        <button type="button" className="button button-ghost" onClick={() => setConfirming(null)}>
                          {t("circle.cancel")}
                        </button>
                      </div>
                    ) : (
                      <div className="actions">
                        <button type="button" className="button button-ghost" disabled={busy} onClick={() => setEditing({ linkId: l.id, scopes: l.scopes })}>
                          {t("circle.links.changeScopes", { name })}
                        </button>
                        <button type="button" className="button button-danger" disabled={busy} onClick={() => setConfirming(l.id)}>
                          {t("circle.links.remove")}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {removed.length > 0 && (
        <>
          <h3 className="section-heading">{t("circle.links.removed")}</h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {removed.map((l) => (
              <li key={l.id} className="hint" style={{ opacity: 0.7 }}>
                {l.granteeName ?? t("circle.links.unnamed")}: {t("circle.links.removed")}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
