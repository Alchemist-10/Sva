import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  accountFetch,
  deleteAccount,
  fetchMe,
  requestEmailCode,
  signOutAccount,
  verifyEmailCode,
} from "../lib/account/client";
import { clearToken, getToken, setToken } from "../lib/account/token";

// The account client runs in the browser; these tests drive it with a fake IndexedDB and a stubbed
// fetch. Nothing here reads a real server, and no email, code or token is ever printed.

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
  requestId: "00000000-0000-4000-8000-000000000001",
});

function openDb(
  name: string,
  seed?: (db: IDBDatabase) => void,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = idb.open(name, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("records", { keyPath: "id" });
      seed?.(req.result);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function seedSva() {
  const db = await openDb("sva");
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("records", "readwrite");
    tx.objectStore("records").put({
      id: "reading-1",
      note: "kept on this device",
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function svaRecordCount(): Promise<number> {
  const db = await openDb("sva");
  const n = await new Promise<number>((resolve, reject) => {
    const req = db
      .transaction("records", "readonly")
      .objectStore("records")
      .count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return n;
}

beforeEach(async () => {
  idb = new IDBFactory();
  vi.stubGlobal("indexedDB", idb);
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  await clearToken();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("token storage", () => {
  it("persists the bearer token in the sva-auth database and clears it", async () => {
    expect(await getToken()).toBeNull();
    await setToken("bearer-1");
    expect(await getToken()).toBe("bearer-1");

    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = idb.open("sva-auth");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    expect(db.objectStoreNames.contains("session")).toBe(true);
    db.close();

    await clearToken();
    expect(await getToken()).toBeNull();
  });

  it("attaches the bearer header to signed-in requests and sends no-store", async () => {
    await setToken("bearer-2");
    fetchMock.mockResolvedValueOnce(
      json({ deleted: true, erasedSubjectIds: [] }),
    );
    await deleteAccount();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/me");
    expect(init.cache).toBe("no-store");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer bearer-2",
    );
  });

  it("stores the token from the set-auth-token header on verify and sends no bearer", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ status: true }, 200, { "set-auth-token": "bearer-3" }),
    );
    const r = await verifyEmailCode("someone@example.test", "123456");

    expect(r.ok).toBe(true);
    expect(await getToken()).toBe("bearer-3");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/auth/sign-in/email-otp");
    expect(
      (init.headers as Record<string, string>).Authorization,
    ).toBeUndefined();
  });

  it("uses the memory fallback when IndexedDB is missing", async () => {
    vi.stubGlobal("indexedDB", undefined);
    await setToken("bearer-memory");
    expect(await getToken()).toBe("bearer-memory");
    await clearToken();
    expect(await getToken()).toBeNull();
  });
});

describe("accountFetch", () => {
  it("sends no request when there is no token", async () => {
    expect(await fetchMe()).toMatchObject({
      ok: false,
      code: "UNAUTHENTICATED",
      status: 401,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps a malformed JSON body to BAD_RESPONSE", async () => {
    fetchMock.mockResolvedValueOnce(new Response("not json", { status: 200 }));
    expect(await requestEmailCode("someone@example.test")).toMatchObject({
      ok: false,
      code: "BAD_RESPONSE",
    });
  });

  it("clears the token on 401 and reports UNAUTHENTICATED", async () => {
    await setToken("bearer-4");
    fetchMock.mockResolvedValueOnce(
      json(envelope("UNAUTHENTICATED", false), 401),
    );
    expect(await fetchMe()).toMatchObject({
      ok: false,
      code: "UNAUTHENTICATED",
      status: 401,
      retryable: false,
    });
    expect(await getToken()).toBeNull();
  });

  it("keeps the token on a server error and marks it retryable", async () => {
    await setToken("bearer-5");
    fetchMock.mockResolvedValueOnce(
      json(envelope("INTERNAL_ERROR", true), 500),
    );
    expect(await fetchMe()).toMatchObject({
      ok: false,
      code: "INTERNAL_ERROR",
      retryable: true,
    });
    expect(await getToken()).toBe("bearer-5");
  });

  it("reports ABORTED when the signal is aborted", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );
    const pending = requestEmailCode("someone@example.test", controller.signal);
    controller.abort();
    expect(await pending).toMatchObject({ ok: false, code: "ABORTED" });
  });

  it("sends PUT with a JSON body and the bearer header", async () => {
    await setToken("bearer-8");
    fetchMock.mockResolvedValueOnce(json({ status: true }));

    const r = await accountFetch("/api/v1/me", z.unknown(), {
      method: "PUT",
      body: { synthetic: true },
    });

    expect(r.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/me");
    expect(init.method).toBe("PUT");
    expect(init.body).toBe(JSON.stringify({ synthetic: true }));
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer bearer-8",
    );
  });

  it("returns ok for a 204 response when the schema is z.undefined()", async () => {
    await setToken("bearer-9");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    const r = await accountFetch("/api/v1/me", z.undefined(), {
      method: "DELETE",
    });

    expect(r).toMatchObject({ ok: true, data: undefined });
    expect(await getToken()).toBe("bearer-9");
  });
});

describe("account actions and local data", () => {
  it("deleteAccount leaves the sva database untouched and clears the token", async () => {
    await seedSva();
    await setToken("bearer-6");
    fetchMock.mockResolvedValueOnce(
      json({ deleted: true, erasedSubjectIds: [] }),
    );

    const r = await deleteAccount();

    expect(r.ok).toBe(true);
    expect(await getToken()).toBeNull();
    expect(await svaRecordCount()).toBe(1);
  });

  it("signOutAccount clears the token even when the server call fails", async () => {
    await setToken("bearer-7");
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await signOutAccount();
    expect(await getToken()).toBeNull();
  });
});
