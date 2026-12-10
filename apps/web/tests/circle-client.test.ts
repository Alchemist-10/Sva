import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptInvite,
  createInvite,
  eraseSubject,
  listLinks,
  registerSubject,
  revokeLink,
  updateLinkScopes,
} from "../lib/account/circle";
import { clearToken, setToken } from "../lib/account/token";
import { SessionManager, StaleSessionError } from "../lib/session/session";

// The circle client runs in the browser. These tests stub fetch and IndexedDB; no real server is read.

let fetchMock: ReturnType<typeof vi.fn>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const envelope = (code: string, retryable: boolean) => ({
  error: { code, message: "Try again.", retryable },
  requestId: "00000000-0000-4000-8000-000000000001",
});

const SUBJECT = "5b1f3c2e-9a7d-4e21-8c3b-1d2e3f4a5b6c";
const LINK = "7e2a9d10-1b2c-4d3e-9f8a-0b1c2d3e4f5a";
const USER = "3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f";

const link = (over: Record<string, unknown> = {}) => ({
  id: LINK,
  subjectId: SUBJECT,
  subjectDisplayName: "Meera",
  granteeUserId: USER,
  granteeName: "Arjun",
  scopes: ["view_summary", "receive_sos"],
  status: "active",
  createdAt: "2026-12-10T10:00:00.000Z",
  revokedAt: null,
  ...over,
});

beforeEach(async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  await setToken("bearer-1");
});

afterEach(async () => {
  await clearToken();
  vi.unstubAllGlobals();
});

describe("registerSubject", () => {
  it("sends only the display name and synthetic true, and returns the subject", async () => {
    fetchMock.mockResolvedValue(
      json({
        id: SUBJECT,
        displayName: "Meera",
        synthetic: true,
        isOwner: true,
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.000Z",
      }),
    );
    const r = await registerSubject({ id: SUBJECT, displayName: "Meera" });
    expect(r.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/v1/subjects/${SUBJECT}`);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ displayName: "Meera", synthetic: true });
  });

  it("returns BAD_RESPONSE when the body does not match the contract", async () => {
    fetchMock.mockResolvedValue(json({ id: "not-a-uuid" }));
    const r = await registerSubject({ id: SUBJECT, displayName: "Meera" });
    expect(r).toEqual({ ok: false, code: "BAD_RESPONSE", retryable: false });
  });
});

describe("createInvite", () => {
  it("posts the scopes and returns the code once", async () => {
    fetchMock.mockResolvedValue(
      json(
        {
          inviteId: LINK,
          token: "A".repeat(22),
          shortCode: "123456",
          scopes: ["view_summary"],
          expiresAt: "2026-12-13T10:00:00.000Z",
        },
        201,
      ),
    );
    const r = await createInvite(SUBJECT, ["view_summary"]);
    expect(r.ok && r.value.shortCode).toBe("123456");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/v1/subjects/${SUBJECT}/invites`);
    expect(JSON.parse(init.body)).toEqual({ scopes: ["view_summary"], inviteeHint: null });
  });

  it("rejects a short code in the response", async () => {
    fetchMock.mockResolvedValue(
      json({
        inviteId: LINK,
        token: "A".repeat(22),
        shortCode: "12345",
        scopes: ["view_summary"],
        expiresAt: "2026-12-13T10:00:00.000Z",
      }, 201),
    );
    const r = await createInvite(SUBJECT, ["view_summary"]);
    expect(r).toEqual({ ok: false, code: "BAD_RESPONSE", retryable: false });
  });
});

describe("acceptInvite", () => {
  it("never calls the server for a code that is not six digits", async () => {
    const r = await acceptInvite("12345");
    expect(r).toEqual({ ok: false, code: "INVALID_INPUT", retryable: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the joined link on success", async () => {
    fetchMock.mockResolvedValue(json(link()));
    const r = await acceptInvite("123456");
    expect(r.ok && r.value.subjectDisplayName).toBe("Meera");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/invites/123456/accept");
  });

  it.each(["INVITE_EXPIRED", "INVITE_USED", "NOT_FOUND", "RATE_LIMITED"] as const)(
    "passes the server code %s through unchanged",
    async (code) => {
      fetchMock.mockResolvedValue(json(envelope(code, false), 409));
      const r = await acceptInvite("123456");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe(code);
    },
  );
});

describe("listLinks", () => {
  it("returns the links from the list response", async () => {
    fetchMock.mockResolvedValue(json({ links: [link(), link({ id: USER, status: "revoked", revokedAt: "2026-12-11T10:00:00.000Z" })] }));
    const r = await listLinks(SUBJECT);
    expect(r.ok && r.value.map((l) => l.status)).toEqual(["active", "revoked"]);
  });

  it("reports NOT_FOUND so the screen can offer sharing to start", async () => {
    fetchMock.mockResolvedValue(json(envelope("NOT_FOUND", false), 404));
    const r = await listLinks(SUBJECT);
    expect(r).toEqual({ ok: false, code: "NOT_FOUND", retryable: false });
  });
});

describe("link changes", () => {
  it("patches scopes", async () => {
    fetchMock.mockResolvedValue(json(link({ scopes: ["view_summary"] })));
    const r = await updateLinkScopes(LINK, ["view_summary"]);
    expect(r.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/v1/links/${LINK}`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ scopes: ["view_summary"] });
  });

  it("revokes and returns the revoked link", async () => {
    fetchMock.mockResolvedValue(json(link({ status: "revoked", revokedAt: "2026-12-11T10:00:00.000Z" })));
    const r = await revokeLink(LINK);
    expect(r.ok && r.value.status).toBe("revoked");
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
  });
});

describe("eraseSubject", () => {
  it("accepts a 204 as success", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const r = await eraseSubject(SUBJECT);
    expect(r.ok).toBe(true);
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
  });

  it("passes a server error through", async () => {
    fetchMock.mockResolvedValue(json(envelope("FORBIDDEN", false), 403));
    const r = await eraseSubject(SUBJECT);
    expect(r).toEqual({ ok: false, code: "FORBIDDEN", retryable: false });
  });
});

describe("signed out", () => {
  it("makes no request without a token", async () => {
    await clearToken();
    const r = await listLinks(SUBJECT);
    expect(r).toEqual({ ok: false, code: "UNAUTHENTICATED", retryable: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("profile switch", () => {
  it("drops a delayed response for the profile that is no longer active", async () => {
    let release: (v: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (release = resolve)));
    const manager = new SessionManager("profile-a");
    const s = manager.current();
    const pending = manager.guard(s, listLinks(SUBJECT, s.signal));
    manager.switchTo("profile-b");
    release(json({ links: [link()] }));
    await expect(pending).rejects.toBeInstanceOf(StaleSessionError);
  });
});
