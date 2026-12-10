import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { completeSignIn, loadInitialSession } from "../lib/account/useAccount";
import { getToken, setToken } from "../lib/account/token";

// The provider's startup check and sign-in step run in the browser; these tests drive the pure
// functions behind it with a fake IndexedDB and a stubbed fetch. No real server, token or email.

let idb: IDBFactory;
let fetchMock: ReturnType<typeof vi.fn>;

const json = (
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

const envelope = (code: string, retryable: boolean) => ({
  error: { code, message: "Sign in again.", retryable },
  requestId: "00000000-0000-4000-8000-000000000002",
});

beforeEach(() => {
  idb = new IDBFactory();
  vi.stubGlobal("indexedDB", idb);
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

describe("loadInitialSession", () => {
  it("makes no request and starts signed out when no token is stored", async () => {
    const s = await loadInitialSession();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(s).toEqual({ status: "signed_out", user: null, error: null });
  });

  it("clears a stored token and starts signed out without an error on 401", async () => {
    await setToken("stale-token");
    fetchMock.mockResolvedValueOnce(
      json(envelope("UNAUTHENTICATED", false), 401),
    );

    const s = await loadInitialSession();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(s).toEqual({ status: "signed_out", user: null, error: null });
    expect(await getToken()).toBeNull();
  });
});

describe("completeSignIn", () => {
  it("leaves no token behind when /me fails after the code is accepted", async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({ status: true }, 200, { "set-auth-token": "bearer-new" }),
      )
      .mockResolvedValueOnce(json(envelope("INTERNAL_ERROR", true), 500));

    const r = await completeSignIn("visitor@example.test", "123456");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.verified).toBe(true);
      expect(r.failure.status).toBe(500);
    }
    expect(await getToken()).toBeNull();
  });
});
