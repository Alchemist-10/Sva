"use client";

import type { CareScope } from "@sva/contracts";
import Link from "next/link";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useProfiles } from "@/components/ProfileProvider";
import { PageHeader } from "@/components/shell/AppShell";
import { LoadingState } from "@/components/ui/StateView";
import { acceptInvite, type CareLink } from "@/lib/account/circle";
import { useAccount } from "@/lib/account/useAccount";
import { circleErrorKey, isShortCode, parseJoinHash } from "@/lib/circle/invite";
import { useLocale, useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n/messages";
import { StaleSessionError } from "@/lib/session/session";
import { SCOPE_KEY } from "./ScopeToggles";

export function JoinHeader() {
  const t = useT();
  return <PageHeader title={t("circle.join.title")} />;
}

export function JoinScreen() {
  const t = useT();
  const locale = useLocale();
  const account = useAccount();
  const { session: manager } = useProfiles();
  // The code lives only in this component's state: never in storage, the URL query, or logs.
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [joined, setJoined] = useState<CareLink | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    Promise.resolve().then(() => setCode(parseJoinHash(window.location.hash) ?? ""));
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isShortCode(code)) {
      setError("circle.error.invalidCode");
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy(true);
    setError(null);
    manager
      .guard(manager.current(), acceptInvite(code, ac.signal))
      .then((r) => {
        if (ac.signal.aborted) return;
        setBusy(false);
        if (r.ok) {
          setJoined(r.value);
          setCode("");
          window.history.replaceState(null, "", window.location.pathname);
        } else {
          setError(circleErrorKey(r.code));
        }
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        setBusy(false);
        if (!(err instanceof StaleSessionError)) setError("circle.error.generic");
      });
  }

  const scopeList = (scopes: CareScope[]) => new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(scopes.map((s) => t(SCOPE_KEY[s])));

  let body: ReactNode;
  if (account.status === "loading") {
    body = <LoadingState />;
  } else if (account.status === "signed_out") {
    body = (
      <div className="card glass">
        <p>{t("circle.join.signInFirst")}</p>
        <div className="actions">
          <Link className="button button-primary" href="/account">
            {t("circle.signedOut.action")}
          </Link>
        </div>
      </div>
    );
  } else if (joined) {
    body = (
      <div className="card glass">
        <p role="status" aria-live="polite">
          {t("circle.join.success", { name: joined.subjectDisplayName, scopes: scopeList(joined.scopes) })}
        </p>
        <div className="actions">
          <Link className="button button-primary" href="/">
            {t("circle.join.toToday")}
          </Link>
        </div>
      </div>
    );
  } else {
    body = (
      <form className="card glass" onSubmit={join}>
        <p className="hint">{t("circle.join.intro")}</p>
        <div className="field">
          <label className="field-label" htmlFor="join-code">
            {t("circle.join.codeLabel")}
          </label>
          <input
            id="join-code"
            className="input"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            aria-describedby="join-code-hint"
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
          <p id="join-code-hint" className="hint">
            {t("circle.join.codeHint")}
          </p>
        </div>
        {error && (
          <p className="notice" role="alert">
            {t(error)}
          </p>
        )}
        <div className="actions">
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? t("circle.join.joining") : t("circle.join.join")}
          </button>
        </div>
      </form>
    );
  }

  return body;
}
