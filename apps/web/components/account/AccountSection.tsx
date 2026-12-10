"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/shell/AppShell";
import { useReturnFocus } from "@/lib/a11y/focusReturn";
import { useAccount } from "@/lib/account/useAccount";
import { useT } from "@/lib/i18n/context";
import { failureKey, type MessageKey, SignIn } from "./SignIn";

// The account page body. Signing in is optional: signed out, this is only the sign-in form, and the
// app behaves the same either way. Deleting the server account is a second, explicit step, and it
// never touches the health records kept on this device.
export function AccountSection() {
  const t = useT();
  const { status, user, error, signOut, deleteAccount } = useAccount();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useReturnFocus(confirming, startRef);

  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  // The heading stays mounted across signed-in and signed-out, so focus lands on it after either change.
  const doSignOut = () => {
    setBusy(true);
    setNotice(null);
    signOut().then(() => {
      setBusy(false);
      headingRef.current?.focus();
    });
  };

  const doDelete = () => {
    setBusy(true);
    setNotice(null);
    deleteAccount().then((r) => {
      setBusy(false);
      if (r.ok) {
        setConfirming(false);
        setNotice("account.delete.done");
        headingRef.current?.focus();
      } else if (r.status !== 401) {
        setNotice(failureKey(r, "delete"));
      }
    });
  };

  const header = (
    <PageHeader title={t("account.heading")} headingRef={headingRef} />
  );

  // One status element for every branch and every notice. It sits in the same place in each
  // branch, so screen readers keep it and announce changes instead of a new region appearing.
  const live = (
    <p
      className={notice ? "notice" : undefined}
      role="status"
      aria-live="polite"
    >
      {notice ? t(notice) : null}
    </p>
  );

  let body: ReactNode;
  if (status === "loading") {
    body = <p className="hint">{t("account.loading")}</p>;
  } else if (status === "signed_out" || !user) {
    body = (
      <div className="card glass">
        <p>{t("account.intro")}</p>
        {error ? (
          <p className="notice" role="alert">
            {t(failureKey(error, "email"))}
          </p>
        ) : null}
        <SignIn />
      </div>
    );
  } else {
    body = (
      <>
        <div className="card glass">
          <p>
            {t("account.signedIn.asEmail", { email: user.email })}{" "}
            {user.role === "admin" ? (
              <span className="chip">{t("account.signedIn.admin")}</span>
            ) : null}
          </p>
          <div className="actions">
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={doSignOut}
            >
              {busy
                ? t("account.signedIn.signingOut")
                : t("account.signedIn.signOut")}
            </button>
          </div>
        </div>
        <div className="delete-action">
          <div className="actions">
            <button
              ref={startRef}
              type="button"
              className="button button-danger"
              disabled={busy}
              aria-expanded={confirming}
              onClick={() => {
                setNotice(null);
                setConfirming(true);
              }}
            >
              {t("account.delete.start")}
            </button>
          </div>
          {confirming ? (
            <div
              className="delete-preview"
              role="group"
              aria-label={t("account.delete.start")}
            >
              <p>{t("account.delete.copy")}</p>
              <div className="actions">
                <button
                  ref={cancelRef}
                  type="button"
                  className="button"
                  disabled={busy}
                  onClick={() => setConfirming(false)}
                >
                  {t("account.delete.cancel")}
                </button>
                <button
                  type="button"
                  className="button button-danger"
                  disabled={busy}
                  onClick={doDelete}
                >
                  {busy
                    ? t("account.delete.deleting")
                    : t("account.delete.confirm")}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      {live}
      {body}
    </>
  );
}
