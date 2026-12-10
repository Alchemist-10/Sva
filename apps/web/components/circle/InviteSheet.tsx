"use client";

import type { CareScope } from "@sva/contracts";
import { useEffect, useRef, useState } from "react";
import { useProfiles } from "@/components/ProfileProvider";
import { Sheet } from "../ui/Sheet";
import { createInvite } from "@/lib/account/circle";
import { circleErrorKey, inviteLink, spokenCode } from "@/lib/circle/invite";
import { useLocale, useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n/messages";
import { formatTime } from "@/lib/i18n/t";
import { StaleSessionError } from "@/lib/session/session";
import { DEFAULT_SCOPES, ScopeToggles } from "./ScopeToggles";
import { QrSvg } from "./QrSvg";

type Invite = { code: string; expiresAt: string; link: string };

// The code lives only in this sheet's state. It is never written to storage, logs or the URL.
export function InviteSheet({ subjectId, timezone, onClose }: { subjectId: string; timezone: string; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const { session: manager } = useProfiles();
  const [scopes, setScopes] = useState<CareScope[]>(DEFAULT_SCOPES);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [copy, setCopy] = useState<"copied" | "failed" | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const copyRef = useRef<HTMLButtonElement>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  // The Create button unmounts once the code appears, so focus moves to the next useful control.
  useEffect(() => {
    if (invite) copyRef.current?.focus();
  }, [invite]);

  const create = () => {
    if (busy || scopes.length === 0) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy(true);
    setNotice(null);
    manager
      .guard(manager.current(), createInvite(subjectId, scopes, ac.signal))
      .then((r) => {
        setBusy(false);
        if (r.ok) {
          setInvite({ code: r.value.shortCode, expiresAt: r.value.expiresAt, link: inviteLink(window.location.origin, r.value.shortCode) });
        } else {
          setNotice(circleErrorKey(r.code));
        }
      })
      .catch((e) => {
        if (e instanceof StaleSessionError) return;
        setBusy(false);
        setNotice("circle.error.generic");
      });
  };

  const copyLink = () => {
    if (!invite || !navigator.clipboard) {
      setCopy("failed");
      return;
    }
    navigator.clipboard.writeText(invite.link).then(
      () => setCopy("copied"),
      () => setCopy("failed"),
    );
  };

  // Sharing is only offered where the platform has a share sheet; the copy button always works.
  const share = () => {
    if (!invite || typeof navigator.share !== "function") return;
    navigator.share({ title: t("circle.invite.shareTitle"), url: invite.link }).catch(() => undefined);
  };

  return (
    <Sheet title={t("circle.invite.title")} onClose={onClose}>
      {!invite ? (
        <>
          <ScopeToggles idPrefix="invite" value={scopes} onChange={setScopes} />
          {scopes.length === 0 && <p className="hint">{t("circle.invite.scopesNeeded")}</p>}
          {notice && (
            <p className="notice" role="alert">
              {t(notice)}
            </p>
          )}
          <div className="actions">
            <button type="button" className="button button-primary" disabled={busy || scopes.length === 0} onClick={create}>
              {busy ? t("circle.saving") : t("circle.invite.create")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="field-label">{t("circle.invite.codeLabel")}</p>
          <p role="img" aria-label={spokenCode(invite.code)} style={{ fontSize: 32, fontWeight: 600, letterSpacing: 4, fontVariantNumeric: "tabular-nums" }}>
            {invite.code}
          </p>
          <p className="hint">{t("circle.invite.expires", { time: formatTime(invite.expiresAt, locale, timezone) })}</p>
          <QrSvg text={invite.link} label={t("circle.invite.qrLabel")} />
          <label className="field">
            <span className="field-label">{t("circle.invite.linkLabel")}</span>
            <input className="input" readOnly value={invite.link} onFocus={(e) => e.currentTarget.select()} style={{ overflowWrap: "anywhere" }} />
          </label>
          <div className="actions">
            <button ref={copyRef} type="button" className="button button-primary" onClick={copyLink}>
              {t("circle.invite.copyLink")}
            </button>
            {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
              <button type="button" className="button button-ghost" onClick={share}>
                {t("circle.invite.share")}
              </button>
            )}
          </div>
          <p role="status" aria-live="polite" className="hint">
            {copy === "copied" ? t("circle.invite.copied") : copy === "failed" ? t("circle.invite.copyFailed") : ""}
          </p>
        </>
      )}
    </Sheet>
  );
}
