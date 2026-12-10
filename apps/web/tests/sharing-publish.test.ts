import { CARE_SCOPES, PutSummaryRequest } from "@sva/contracts";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, setToken } from "../lib/account/token";
import { DoseRepository } from "../lib/db/doses";
import { openDb } from "../lib/db/idb";
import { ObservationRepository } from "../lib/db/observations";
import { PlanRepository } from "../lib/db/plans";
import { ProfileRepository } from "../lib/db/profiles";
import { SharingRepository } from "../lib/db/sharing";
import { SessionManager } from "../lib/session/session";
import { loadSummaryInput, publishSummary, type SyncContext } from "../lib/sharing/publish";
import { buildSharedSummary, summaryHash } from "../lib/sharing/summary";

const NOW = new Date("2026-12-10T06:00:00Z");
const AT = new Date("2026-12-10T06:01:00Z");
const LINK_ID = "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c02";
const GRANTEE = "5f0c1c55-6a1e-4c1b-9e1a-0d3e5a7b9c03";

let idb: IDBFactory;
let fetchMock: ReturnType<typeof vi.fn>;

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

const seed = async () => {
  const db = await openDb(new IDBFactory());
  const profiles = new ProfileRepository(db);
  const [meera, arjun] = await profiles.seedDemo();
  await profiles.setActive(meera.id);
  const repos = {
    plans: new PlanRepository(db),
    doses: new DoseRepository(db),
    observations: new ObservationRepository(db),
    sharing: new SharingRepository(db),
  };
  const manager = new SessionManager(meera.id);
  // The session is taken when the sync tick starts, as SharingSync does.
  const ctx = (signedIn = true): SyncContext => ({ manager, session: manager.current(), profile: meera, repos, signedIn });
  return { profiles, repos, manager, meera, arjun, ctx };
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const link = (subjectId: string, status: "active" | "revoked") => ({
  id: LINK_ID,
  subjectId,
  subjectDisplayName: "Meera",
  granteeUserId: GRANTEE,
  granteeName: null,
  scopes: [CARE_SCOPES[0]],
  status,
  createdAt: "2026-12-01T00:00:00Z",
  revokedAt: status === "revoked" ? "2026-12-05T00:00:00Z" : null,
});

const sentPuts = () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "PUT");

// Answers the links GET with `links` and the summary PUT with `put`.
const route = (links: unknown[], put: Response = new Response(null, { status: 204 })) => {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => (init?.method === "PUT" ? put : json({ links })));
};

describe("publishSummary", () => {
  it("is skipped when signed out and sends nothing", async () => {
    const { ctx, meera, repos } = await seed();
    const result = await publishSummary(ctx(false), meera.id, { now: NOW });
    expect(result).toEqual({ status: "skipped", reason: "signed_out" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await repos.sharing.get(meera.id)).lastPublishedAt).toBeNull();
  });

  it("is skipped when the person has no active link", async () => {
    const { ctx, meera } = await seed();
    await setToken("bearer-1");
    route([link(meera.id, "revoked")]);
    const result = await publishSummary(ctx(), meera.id, { now: NOW });
    expect(result).toEqual({ status: "skipped", reason: "no_active_link" });
    expect(sentPuts()).toHaveLength(0);
  });

  it("does not send again when the summary hash is unchanged", async () => {
    const { ctx, meera, repos } = await seed();
    const hash = await summaryHash(buildSharedSummary(await loadSummaryInput(repos, meera, NOW)));
    await repos.sharing.recordPublish(meera.id, { hash, at: AT });
    route([link(meera.id, "active")]);
    const result = await publishSummary(ctx(), meera.id, { now: NOW });
    expect(result).toEqual({ status: "unchanged" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a valid PutSummaryRequest and records the hash", async () => {
    const { ctx, meera, repos } = await seed();
    await setToken("bearer-1");
    route([link(meera.id, "active")]);
    const result = await publishSummary(ctx(), meera.id, { now: NOW });
    expect(result).toEqual({ status: "published" });

    const [[url, init]] = sentPuts();
    expect(String(url)).toContain(`/api/v1/subjects/${meera.id}/summary`);
    const body = JSON.parse(String((init as RequestInit).body));
    expect(PutSummaryRequest.safeParse(body).success).toBe(true);
    expect(body.summary.subjectId).toBe(meera.id);

    const record = await repos.sharing.get(meera.id);
    expect(record).toMatchObject({ lastPublishedAt: NOW.toISOString(), lastError: null });
    expect(record.lastPayloadHash).toMatch(/\S/);
  });

  it("records the error code when the send fails", async () => {
    const { ctx, meera, repos } = await seed();
    await setToken("bearer-1");
    route([link(meera.id, "active")], json({ error: { code: "INTERNAL", message: "Try again later", retryable: true }, requestId: LINK_ID }, 503));
    const result = await publishSummary(ctx(), meera.id, { now: NOW });
    expect(result.status).toBe("failed");
    expect(result.reason).toBeTruthy();
    expect((await repos.sharing.get(meera.id)).lastError).toBe(result.reason);
    expect((await repos.sharing.get(meera.id)).lastPublishedAt).toBeNull();
  });

  it("sends again after a reset even when the content is unchanged", async () => {
    const { ctx, meera, repos } = await seed();
    await setToken("bearer-1");
    route([link(meera.id, "active")]);
    expect(await publishSummary(ctx(), meera.id, { now: NOW })).toEqual({ status: "published" });
    await repos.sharing.resetPublish(meera.id, meera.id);
    expect(await publishSummary(ctx(), meera.id, { now: NOW })).toEqual({ status: "published" });
    expect(sentPuts()).toHaveLength(2);
  });

  it("stores nothing when the profile switches while the request is in flight", async () => {
    const { ctx, meera, arjun, manager, repos } = await seed();
    await setToken("bearer-1");
    fetchMock.mockImplementation(async () => {
      manager.switchTo(arjun.id);
      return json({ links: [link(meera.id, "active")] });
    });
    const result = await publishSummary(ctx(), meera.id, { now: NOW });
    expect(result).toEqual({ status: "skipped", reason: "profile_changed" });
    expect(sentPuts()).toHaveLength(0);
    expect(await repos.sharing.get(meera.id)).toMatchObject({ lastPublishedAt: null, lastPayloadHash: null, lastError: null });
  });
});
