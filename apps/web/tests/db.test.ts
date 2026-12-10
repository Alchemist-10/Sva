import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { openDb } from "../lib/db/idb";
import { DEMO_PROFILES, ProfileNotFound, ProfileRepository } from "../lib/db/profiles";

const fresh = () => new IDBFactory();
const repoFor = async (f: IDBFactory) => new ProfileRepository(await openDb(f));

describe("ProfileRepository", () => {
  it("starts empty with no active profile", async () => {
    const r = await repoFor(fresh());
    expect(await r.list()).toEqual([]);
    expect(await r.getActive()).toBeNull();
  });

  it("seeds the fictional demo profiles idempotently", async () => {
    const r = await repoFor(fresh());
    await r.seedDemo();
    const twice = await r.seedDemo();
    expect(twice.map((p) => p.id)).toEqual(DEMO_PROFILES.map((p) => p.id));
    expect(twice.every((p) => p.synthetic && p.timezone === "Asia/Kolkata")).toBe(true);
  });

  it("persists active profile, locale and timezone across a reload", async () => {
    const f = fresh();
    const db1 = await openDb(f);
    const r1 = new ProfileRepository(db1);
    const [meera] = await r1.seedDemo();
    await r1.setActive(meera.id);
    await r1.setLocale(meera.id, "hi-IN");
    await r1.setTimezone(meera.id, "Asia/Dubai");
    db1.close();

    const r2 = await repoFor(f);
    const active = await r2.getActive();
    expect(active?.id).toBe(meera.id);
    expect(active?.locale).toBe("hi-IN");
    expect(active?.timezone).toBe("Asia/Dubai");
  });

  it("keeps prepared visit questions after reopening the database and isolates them by profile", async () => {
    const f = fresh();
    const db = await openDb(f);
    const repo = new ProfileRepository(db);
    const [meera, arjun] = await repo.seedDemo();
    const question = { id: crypto.randomUUID(), text: "When should I come back?", locale: "en-IN" as const };
    await repo.setActive(meera.id);
    await repo.changePreparedQuestions(meera.id, { kind: "add", question });
    await repo.changePreparedQuestions(meera.id, { kind: "add", question });
    db.close();

    const reopened = await repoFor(f);
    expect((await reopened.getActive())?.preparedQuestions).toEqual([question]);
    await reopened.setActive(arjun.id);
    expect((await reopened.getActive())?.preparedQuestions ?? []).toEqual([]);
    await expect(reopened.changePreparedQuestions(meera.id, { kind: "remove", id: question.id })).rejects.toThrow("no longer active");
    await reopened.setActive(meera.id);
    expect((await reopened.getActive())?.preparedQuestions).toEqual([question]);
    await reopened.changePreparedQuestions(meera.id, { kind: "remove", id: question.id });
    expect((await reopened.get(meera.id))?.preparedQuestions).toEqual([]);
  });

  it("rejects unknown profiles, locales and timezones without writing", async () => {
    const r = await repoFor(fresh());
    const [meera] = await r.seedDemo();
    await r.setActive(meera.id);
    await expect(r.setActive(crypto.randomUUID())).rejects.toBeInstanceOf(ProfileNotFound);
    expect((await r.getActive())?.id).toBe(meera.id);
    await expect(r.setLocale(meera.id, "ta-IN" as never)).rejects.toThrow();
    await expect(r.setTimezone(meera.id, "Mars/Olympus")).rejects.toThrow();
    await expect(r.setTimezone(meera.id, "IST")).rejects.toThrow();
    expect((await r.get(meera.id))?.locale).toBe("ml-IN");
  });

  it("loads profiles saved before voice language existed without a voiceLocale", async () => {
    const r = await repoFor(fresh());
    const [meera] = await r.seedDemo();
    const loaded = await r.get(meera.id);
    expect(loaded).not.toBeNull();
    expect(loaded?.voiceLocale).toBeUndefined();
    expect(loaded?.locale).toBe("ml-IN");
  });

  it("persists voice language across reopening the database", async () => {
    const f = fresh();
    const db1 = await openDb(f);
    const r1 = new ProfileRepository(db1);
    const [meera] = await r1.seedDemo();
    await r1.setVoiceLocale(meera.id, "hi-IN");
    db1.close();

    const r2 = await repoFor(f);
    expect((await r2.get(meera.id))?.voiceLocale).toBe("hi-IN");
    expect((await r2.get(meera.id))?.locale).toBe("ml-IN");
  });

  it("rejects an invalid voice locale without writing", async () => {
    const r = await repoFor(fresh());
    const [meera] = await r.seedDemo();
    await r.setVoiceLocale(meera.id, "hi-IN");
    await expect(r.setVoiceLocale(meera.id, "ta-IN" as never)).rejects.toThrow();
    expect((await r.get(meera.id))?.voiceLocale).toBe("hi-IN");
  });

  it("creates validated synthetic profiles and can clear the active one", async () => {
    const r = await repoFor(fresh());
    const p = await r.create({ displayName: "Test", relation: "Self (fictional)", locale: "en-IN", timezone: "Asia/Kolkata" });
    expect(p.synthetic).toBe(true);
    await r.setActive(p.id);
    await r.setActive(null);
    expect(await r.getActive()).toBeNull();
    await expect(r.create({ displayName: " ", relation: "x", locale: "en-IN", timezone: "Asia/Kolkata" })).rejects.toThrow();
  });
});
