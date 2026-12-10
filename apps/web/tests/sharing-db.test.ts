import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { buildExport } from "../lib/db/export";
import { openDb } from "../lib/db/idb";
import { ProfileRepository } from "../lib/db/profiles";
import { SharingRejected, SharingRepository } from "../lib/db/sharing";

const NOW = new Date("2026-12-10T06:00:00Z");
const AT = new Date("2026-12-10T06:01:00Z");

const seed = async () => {
  const db = await openDb(new IDBFactory());
  const profiles = new ProfileRepository(db);
  const [meera, arjun] = await profiles.seedDemo();
  await profiles.setActive(meera.id);
  return { db, meera: meera.id, arjun: arjun.id, profiles, repo: new SharingRepository(db) };
};

describe("SharingRepository", () => {
  it("returns a default record when none is stored", async () => {
    const { repo, meera } = await seed();
    expect(await repo.get(meera)).toEqual({ profileId: meera, shareReadings: false, lastPublishedAt: null, lastPayloadHash: null, lastError: null });
  });

  it("stores the readings choice for the active profile", async () => {
    const { repo, meera } = await seed();
    await repo.setShareReadings(meera, meera, true);
    expect((await repo.get(meera)).shareReadings).toBe(true);
    await repo.setShareReadings(meera, meera, false);
    expect((await repo.get(meera)).shareReadings).toBe(false);
  });

  it("records a publish and clears the last error", async () => {
    const { repo, meera } = await seed();
    await repo.recordError(meera, "network");
    await repo.recordPublish(meera, { hash: "abc", at: AT });
    expect(await repo.get(meera)).toMatchObject({ lastPublishedAt: AT.toISOString(), lastPayloadHash: "abc", lastError: null });
  });

  it("records an error code and keeps the last publish", async () => {
    const { repo, meera } = await seed();
    await repo.recordPublish(meera, { hash: "abc", at: AT });
    await repo.recordError(meera, "http_503");
    expect(await repo.get(meera)).toMatchObject({ lastPublishedAt: AT.toISOString(), lastPayloadHash: "abc", lastError: "http_503" });
  });

  it("resets the publish state so the next send is not skipped", async () => {
    const { repo, meera } = await seed();
    await repo.recordPublish(meera, { hash: "abc", at: AT });
    await repo.recordError(meera, "http_503");
    await repo.resetPublish(meera, meera);
    expect(await repo.get(meera)).toMatchObject({ lastPublishedAt: null, lastPayloadHash: null, lastError: null });
  });

  it("refuses to write for a profile that is not the active one", async () => {
    const { repo, meera, arjun } = await seed();
    await expect(repo.setShareReadings(meera, arjun, true)).rejects.toBeInstanceOf(SharingRejected);
    await expect(repo.recordPublish(arjun, { hash: "x", at: AT })).rejects.toBeInstanceOf(SharingRejected);
    expect((await repo.get(arjun)).lastPublishedAt).toBeNull();
  });

  it("drops a late result for a profile that is no longer active", async () => {
    const { repo, profiles, meera, arjun } = await seed();
    await profiles.setActive(arjun);
    await expect(repo.recordPublish(meera, { hash: "late", at: AT })).rejects.toBeInstanceOf(SharingRejected);
    await expect(repo.recordError(meera, "network")).rejects.toBeInstanceOf(SharingRejected);
    expect(await repo.get(meera)).toMatchObject({ lastPublishedAt: null, lastPayloadHash: null, lastError: null });
  });

  it("is included in the profile export", async () => {
    const { db, repo, meera } = await seed();
    await repo.setShareReadings(meera, meera, true);
    const e = await buildExport(db, meera, NOW);
    expect(e.counts.sharing).toBe(1);
    expect(e.records.sharing).toEqual([expect.objectContaining({ profileId: meera, shareReadings: true })]);
  });
});
