import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { voiceLocaleFor } from "../components/ProfileProvider";
import { openDb } from "../lib/db/idb";
import { ProfileRepository } from "../lib/db/profiles";

describe("voice language fallback", () => {
  it("uses the screen language when a profile has no voiceLocale", () => {
    expect(voiceLocaleFor({ locale: "ml-IN", voiceLocale: undefined })).toBe("ml-IN");
  });

  it("uses the stored voiceLocale when present", () => {
    expect(voiceLocaleFor({ locale: "ml-IN", voiceLocale: "hi-IN" })).toBe("hi-IN");
  });

  it("falls back to English when there is no active profile", () => {
    expect(voiceLocaleFor(null)).toBe("en-IN");
  });
});

describe("onboarding language choice", () => {
  it("saves both chosen languages on the demo profile that gets activated", async () => {
    const db = await openDb(new IDBFactory());
    const r = new ProfileRepository(db);
    const list = await r.seedDemo();
    const chosen = await r.setLocales(list[0].id, { locale: "hi-IN", voiceLocale: "ml-IN" });
    const active = await r.setActive(chosen.id);
    expect(active?.locale).toBe("hi-IN");
    expect(active?.voiceLocale).toBe("ml-IN");
    expect(voiceLocaleFor(active)).toBe("ml-IN");
  });

  it("leaves the stored voice language alone when only the screen language is set", async () => {
    const db = await openDb(new IDBFactory());
    const r = new ProfileRepository(db);
    const [first] = await r.seedDemo();
    await r.setVoiceLocale(first.id, "hi-IN");
    const updated = await r.setLocales(first.id, { locale: "en-IN" });
    expect(updated.locale).toBe("en-IN");
    expect(updated.voiceLocale).toBe("hi-IN");
  });
});
