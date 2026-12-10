"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  type AccountFailure,
  type AccountUser,
  deleteAccount as deleteAccountRequest,
  fetchMe,
  requestEmailCode,
  signOutAccount,
  verifyEmailCode,
} from "./client";
import { clearToken, getToken } from "./token";

export type AccountStatus = "loading" | "signed_out" | "signed_in";

type Outcome = { ok: true } | AccountFailure;

type AccountValue = {
  status: AccountStatus;
  user: AccountUser | null;
  // Set only when the last refresh failed for a reason the user can retry (network, server).
  // A 401 is not an error: the token is gone and the app is simply signed out.
  error: AccountFailure | null;
  requestCode: (email: string) => Promise<Outcome>;
  verifyCode: (email: string, otp: string) => Promise<Outcome>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<Outcome>;
};

const AccountContext = createContext<AccountValue | null>(null);

export type InitialSession = {
  status: "signed_in" | "signed_out";
  user: AccountUser | null;
  error: AccountFailure | null;
};

// Startup check. With no token there is no request at all. A 401 means the token is gone, so it is
// dropped and the app starts signed out without an error.
export async function loadInitialSession(): Promise<InitialSession> {
  const token = await getToken();
  if (!token) return { status: "signed_out", user: null, error: null };
  const me = await fetchMe();
  if (me.ok) return { status: "signed_in", user: me.data, error: null };
  if (me.status === 401) {
    await clearToken();
    return { status: "signed_out", user: null, error: null };
  }
  return { status: "signed_out", user: null, error: me };
}

export type SignInResult =
  | { ok: true; user: AccountUser }
  | { ok: false; verified: boolean; failure: AccountFailure };

// The token is stored by verifyEmailCode but the session is only real once /me confirms it. If that
// check fails, the token is dropped so no orphan token stays behind.
export async function completeSignIn(
  email: string,
  otp: string,
): Promise<SignInResult> {
  const r = await verifyEmailCode(email, otp);
  if (!r.ok) return { ok: false, verified: false, failure: r };
  const me = await fetchMe();
  if (me.ok) return { ok: true, user: me.data };
  await clearToken();
  return { ok: false, verified: true, failure: me };
}

// Mounted above AppShell so the optional account is one shared state, but it never blocks the
// app: with no token it makes no request at all, and a failed check only leaves the user signed out.
export function AccountProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AccountStatus>("loading");
  const [user, setUser] = useState<AccountUser | null>(null);
  const [error, setError] = useState<AccountFailure | null>(null);

  useEffect(() => {
    let alive = true;
    loadInitialSession().then((s) => {
      if (!alive) return;
      setUser(s.user);
      setError(s.error);
      setStatus(s.status);
    });
    return () => {
      alive = false;
    };
  }, []);

  const value = useMemo<AccountValue>(() => {
    // A 401 from any call means the server no longer knows this token; the client has already
    // cleared it, so the UI only needs to go signed out without an error message.
    const apply = (f: AccountFailure): Outcome => {
      if (f.status === 401) {
        setUser(null);
        setError(null);
        setStatus("signed_out");
      }
      return f;
    };
    const signedIn = (data: AccountUser) => {
      setUser(data);
      setError(null);
      setStatus("signed_in");
    };
    return {
      status,
      user,
      error,
      requestCode: async (email) => {
        const r = await requestEmailCode(email);
        return r.ok ? { ok: true } : apply(r);
      },
      verifyCode: async (email, otp) => {
        const r = await completeSignIn(email, otp);
        if (r.ok) {
          signedIn(r.user);
          return { ok: true };
        }
        if (!r.verified) return apply(r.failure);
        // The code was accepted but /me failed: the token is already dropped, so show signed out.
        setUser(null);
        setError(r.failure.status === 401 ? null : r.failure);
        setStatus("signed_out");
        return apply(r.failure);
      },
      signOut: async () => {
        await signOutAccount();
        setUser(null);
        setError(null);
        setStatus("signed_out");
      },
      deleteAccount: async () => {
        const r = await deleteAccountRequest();
        if (r.ok) {
          setUser(null);
          setError(null);
          setStatus("signed_out");
          return { ok: true };
        }
        return apply(r);
      },
    };
  }, [status, user, error]);

  return (
    <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
  );
}

export function useAccount(): AccountValue {
  const v = useContext(AccountContext);
  if (!v) throw new Error("useAccount must be used inside AccountProvider");
  return v;
}
