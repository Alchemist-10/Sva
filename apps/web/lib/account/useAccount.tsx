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
import { getToken } from "./token";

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

// Mounted above AppShell so the optional account is one shared state, but it never blocks the
// app: with no token it makes no request at all, and a failed check only leaves the user signed out.
export function AccountProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AccountStatus>("loading");
  const [user, setUser] = useState<AccountUser | null>(null);
  const [error, setError] = useState<AccountFailure | null>(null);

  useEffect(() => {
    let alive = true;
    getToken().then((token) => {
      if (!alive) return;
      if (!token) {
        setStatus("signed_out");
        return;
      }
      fetchMe().then((r) => {
        if (!alive) return;
        if (r.ok) {
          setUser(r.data);
          setError(null);
          setStatus("signed_in");
          return;
        }
        setUser(null);
        setStatus("signed_out");
        setError(r.status === 401 ? null : r);
      });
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
        const r = await verifyEmailCode(email, otp);
        if (!r.ok) return apply(r);
        const me = await fetchMe();
        if (me.ok) {
          signedIn(me.data);
          return { ok: true };
        }
        return apply(me);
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
