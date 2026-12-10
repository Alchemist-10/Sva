import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCircle, fetchPersonSummary } from "../lib/account/circleView";
import { clearToken, setToken } from "../lib/account/token";

// The circle client runs in the browser; these tests drive it with a fake IndexedDB and a stubbed
// fetch. Only synthetic names and ids are used here.

let fetchMock: ReturnType<typeof vi.fn>;

const SUBJECT_ID = "7d1f0c2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f";
const NOW_ISO = "2026-12-10T12:00:00.000Z";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const envelope = (code: string, retryable: boolean) => ({
  error: { code, message: "Sign in again.", retryable },
  requestId: "00000000-0000-4000-8000-000000000001",
});

const person = {
  subjectId: SUBJECT_ID,
  displayName: "Sample Person",
  scopes: ["view_adherence"],
  summary: {
    schemaVersion: "1.0",
    subjectId: SUBJECT_ID,
    localDate: "2026-12-10",
    timezone: "Asia/Kolkata",
    generatedAt: NOW_ISO,
    doses: [
      {
        occurrenceId: "o-1",
        medicineLabel: "Sample tablet",
        slotTime: "08:00",
        status: "taken",
      },
    ],
    nextFollowUp: null,
    readings: null,
    emergencyCard: null,
  },
  publishedAt: NOW_ISO,
  stale: false,
  sosActive: false,
};

beforeEach(async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  await clearToken();
  await setToken("bearer-circle");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchPersonSummary", () => {
  it("returns the person when the body matches CirclePerson", async () => {
    fetchMock.mockResolvedValueOnce(json(person));
    const result = await fetchPersonSummary(SUBJECT_ID);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.displayName).toBe("Sample Person");
      expect(result.data.summary?.doses).toHaveLength(1);
    }
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain(`/api/v1/subjects/${SUBJECT_ID}/summary`);
  });

  it("returns BAD_RESPONSE when the body is malformed", async () => {
    fetchMock.mockResolvedValueOnce(json({ displayName: "Sample Person" }));
    const result = await fetchPersonSummary(SUBJECT_ID);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("BAD_RESPONSE");
  });

  it("returns UNAUTHENTICATED on a 401", async () => {
    fetchMock.mockResolvedValueOnce(json(envelope("UNAUTHENTICATED", false), 401));
    const result = await fetchPersonSummary(SUBJECT_ID);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("UNAUTHENTICATED");
  });

  it("returns LINK_REVOKED when the link was taken away", async () => {
    fetchMock.mockResolvedValueOnce(json(envelope("LINK_REVOKED", false), 403));
    const result = await fetchPersonSummary(SUBJECT_ID);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("LINK_REVOKED");
  });

  it("never throws when the network fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("network down"));
    const result = await fetchPersonSummary(SUBJECT_ID);
    expect(result.ok).toBe(false);
  });
});

describe("fetchCircle", () => {
  it("returns the list of people when the body is valid", async () => {
    fetchMock.mockResolvedValueOnce(json({ people: [person] }));
    const result = await fetchCircle();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.people).toHaveLength(1);
  });

  it("returns BAD_RESPONSE when people is missing", async () => {
    fetchMock.mockResolvedValueOnce(json({ items: [] }));
    const result = await fetchCircle();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("BAD_RESPONSE");
  });

  it("never throws when the network fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("network down"));
    const result = await fetchCircle();
    expect(result.ok).toBe(false);
  });
});
