"use client";

import { type FormEvent, useId, useState } from "react";
import type { AccountFailure } from "@/lib/account/client";
import { useAccount } from "@/lib/account/useAccount";
import { useT } from "@/lib/i18n/context";

export type MessageKey = Parameters<ReturnType<typeof useT>>[0];

// Server codes become one plain sentence each. The raw server message is never shown: it is
// English and not written for this screen.
export function failureKey(
  f: AccountFailure,
  step: "email" | "code",
): MessageKey {
  if (f.code === "INVALID_INPUT")
    return step === "email"
      ? "account.error.invalidEmail"
      : "account.error.invalidCode";
  if (f.code === "RATE_LIMITED") return "account.error.rateLimited";
  if (f.code === "NETWORK" || f.code === "ABORTED")
    return "account.error.network";
  return "account.error.generic";
}

// Two steps: the address gets a six-digit code, then the code signs the device in. The code is never
// logged or stored outside the request.
export function SignIn() {
  const t = useT();
  const { requestCode, verifyCode } = useAccount();
  const id = useId();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);

  const sendCode = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const address = email.trim();
    setBusy(true);
    setNotice(null);
    requestCode(address).then((r) => {
      setBusy(false);
      if (r.ok) {
        setEmail(address);
        setCode("");
        setStep("code");
      } else {
        setNotice(failureKey(r, "email"));
      }
    });
  };

  const verify = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    verifyCode(email, code.trim()).then((r) => {
      setBusy(false);
      if (!r.ok) setNotice(failureKey(r, "code"));
    });
  };

  const changeEmail = () => {
    setStep("email");
    setCode("");
    setNotice(null);
  };

  return (
    <div className="sign-in">
      <p className="hint">{t("account.signIn.processing")}</p>
      {step === "email" ? (
        <form onSubmit={sendCode}>
          <div className="field">
            <label className="field-label" htmlFor={`${id}-email`}>
              {t("account.signIn.emailLabel")}
            </label>
            <input
              id={`${id}-email`}
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="actions">
            <button type="submit" className="button" disabled={busy}>
              {t("account.signIn.sendCode")}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={verify}>
          <div className="field">
            <label className="field-label" htmlFor={`${id}-code`}>
              {t("account.signIn.codeLabel")}
            </label>
            <input
              id={`${id}-code`}
              type="text"
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="actions">
            <button type="submit" className="button" disabled={busy}>
              {busy
                ? t("account.signIn.verifying")
                : t("account.signIn.verify")}
            </button>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={changeEmail}
            >
              {t("account.signIn.changeEmail")}
            </button>
          </div>
        </form>
      )}
      <p className="hint" aria-live="polite">
        {notice
          ? t(notice)
          : step === "code"
            ? t("account.signIn.codeSent", { email })
            : ""}
      </p>
    </div>
  );
}
