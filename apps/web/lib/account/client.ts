import "@/lib/zodConfig";
import {
  DeleteMeResponse,
  MeResponse,
  ServerErrorEnvelope,
  type ServerErrorCode,
} from "@sva/contracts";
import { z } from "zod";
import { apiUrl, type ApiPath } from "@/lib/platform/api";
import { clearToken, getToken, setToken } from "./token";

export type AccountUser = z.infer<typeof MeResponse>;
export type AccountErrorCode =
  ServerErrorCode | "BAD_RESPONSE" | "NETWORK" | "ABORTED";

export type AccountFailure = {
  ok: false;
  code: AccountErrorCode;
  status: number;
  retryable: boolean;
};
export type AccountResult<T> =
  { ok: true; data: T; res: Response } | AccountFailure;

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Init = {
  method?: Method;
  body?: unknown;
  signal?: AbortSignal;
  auth?: boolean;
};

// Better Auth and the Sva error envelope both come back as JSON; anything else is a server
// problem we map from the HTTP status alone.
function codeForStatus(status: number): AccountErrorCode {
  if (status === 401) return "UNAUTHENTICATED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "CONFLICT";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "INTERNAL_ERROR";
  return "INVALID_INPUT";
}

const failure = (
  code: AccountErrorCode,
  status: number,
  retryable: boolean,
): AccountFailure => ({ ok: false, code, status, retryable });

// Every account call goes through here so the same rules apply everywhere: no-store, one bearer
// header when signed in, a 401 always clears the token, and a response that does not match the
// schema is a BAD_RESPONSE instead of data the UI has not checked.
export async function accountFetch<T>(
  path: ApiPath,
  schema: z.ZodType<T>,
  init: Init = {},
): Promise<AccountResult<T>> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  const auth = init.auth ?? true;
  if (auth) {
    const token = await getToken();
    if (!token) return failure("UNAUTHENTICATED", 401, false);
    headers.Authorization = `Bearer ${token}`;
  }
  if (init.body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: init.signal,
    });
  } catch (e) {
    if (
      init.signal?.aborted ||
      (e instanceof DOMException && e.name === "AbortError")
    )
      return failure("ABORTED", 0, false);
    return failure("NETWORK", 0, true);
  }

  // A 204 has no body by definition, so it is not parsed; the schema decides whether it is valid
  // (z.undefined() accepts it, any object schema rejects it as BAD_RESPONSE).
  let json: unknown;
  if (res.status === 204) {
    json = undefined;
  } else {
    try {
      json = await res.json();
    } catch {
      if (res.ok) return failure("BAD_RESPONSE", res.status, false);
      json = undefined;
    }
  }

  if (!res.ok) {
    if (res.status === 401 && auth) await clearToken();
    const env = ServerErrorEnvelope.safeParse(json);
    if (env.success)
      return failure(env.data.error.code, res.status, env.data.error.retryable);
    const retryable = res.status >= 500 || res.status === 429;
    return failure(codeForStatus(res.status), res.status, retryable);
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) return failure("BAD_RESPONSE", res.status, false);
  return { ok: true, data: parsed.data, res };
}

export function requestEmailCode(email: string, signal?: AbortSignal) {
  return accountFetch(
    "/api/auth/email-otp/send-verification-otp",
    z.unknown(),
    {
      method: "POST",
      body: { email, type: "sign-in" },
      auth: false,
      signal,
    },
  );
}

// The bearer token is not in the JSON body; Better Auth returns it in this response header.
export async function verifyEmailCode(
  email: string,
  otp: string,
  signal?: AbortSignal,
): Promise<AccountResult<unknown>> {
  const r = await accountFetch("/api/auth/sign-in/email-otp", z.unknown(), {
    method: "POST",
    body: { email, otp },
    auth: false,
    signal,
  });
  if (!r.ok) return r;
  const token = r.res.headers.get("set-auth-token");
  if (!token) return failure("BAD_RESPONSE", r.res.status, false);
  await setToken(token);
  return r;
}

export function fetchMe(signal?: AbortSignal) {
  return accountFetch("/api/v1/me", MeResponse, { signal });
}

// Sign-out is best effort: the local token is dropped even when the server call fails, so the
// device is never left signed in because of a network problem.
export async function signOutAccount(signal?: AbortSignal): Promise<void> {
  await accountFetch("/api/auth/sign-out", z.unknown(), {
    method: "POST",
    body: {},
    signal,
  });
  await clearToken();
}

// The local token is kept on failure so the user can try again. Health records in "sva" are never
// touched here: this only calls the server and forgets the token.
export async function deleteAccount(
  signal?: AbortSignal,
): Promise<AccountResult<z.infer<typeof DeleteMeResponse>>> {
  const r = await accountFetch("/api/v1/me", DeleteMeResponse, {
    method: "DELETE",
    signal,
  });
  if (r.ok) await clearToken();
  return r;
}
