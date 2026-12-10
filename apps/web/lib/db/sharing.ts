import { z } from "zod";
import { getDeviceId, request, StampFields, stamp, transact } from "./idb";
import { Profile } from "./profiles";

// Caregiver-sharing state for one profile (#148). Holds the "share readings" choice and
// the result of the last publish only; no health content is stored here.
export const SharingRecord = z.strictObject({
  ...StampFields,
  profileId: z.uuid(),
  shareReadings: z.boolean(),
  lastPublishedAt: z.iso.datetime().nullable(),
  lastPayloadHash: z.string().nullable(),
  lastError: z.string().nullable(),
});
export type SharingRecord = z.infer<typeof SharingRecord>;

type SharingFields = Pick<SharingRecord, "shareReadings" | "lastPublishedAt" | "lastPayloadHash" | "lastError">;

export class SharingRejected extends Error {
  constructor(readonly reason: "profile" | "invalid") {
    super(reason);
    this.name = "SharingRejected";
  }
}

const fields = (r: SharingFields): SharingFields => ({
  shareReadings: r.shareReadings,
  lastPublishedAt: r.lastPublishedAt,
  lastPayloadHash: r.lastPayloadHash,
  lastError: r.lastError,
});

const defaultRecord = (profileId: string): SharingRecord => ({
  profileId,
  shareReadings: false,
  lastPublishedAt: null,
  lastPayloadHash: null,
  lastError: null,
});

export class SharingRepository {
  constructor(private readonly db: IDBDatabase) {}

  async get(profileId: string): Promise<SharingRecord> {
    const row = await transact(this.db, ["sharing"], "readonly", (t) => request(t.objectStore("sharing").get(profileId)));
    const p = SharingRecord.safeParse(row);
    return p.success && p.data.profileId === profileId ? p.data : defaultRecord(profileId);
  }

  setShareReadings(activeProfileId: string, profileId: string, value: boolean): Promise<SharingRecord> {
    return this.write(activeProfileId, profileId, new Date(), (c) => ({ ...fields(c), shareReadings: value }));
  }

  // Only called after a summary was accepted by the server; `at` is the time of that send.
  recordPublish(profileId: string, { hash, at }: { hash: string; at: Date }): Promise<SharingRecord> {
    return this.write(profileId, profileId, at, (c) => ({ ...fields(c), lastPublishedAt: at.toISOString(), lastPayloadHash: hash, lastError: null }));
  }

  // Called after the link is erased or registered again, so the next publish is not skipped by a stale hash.
  resetPublish(activeProfileId: string, profileId: string): Promise<SharingRecord> {
    return this.write(activeProfileId, profileId, new Date(), (c) => ({ ...fields(c), lastPublishedAt: null, lastPayloadHash: null, lastError: null }));
  }

  // `code` is a short machine code, never a message that could carry health text.
  recordError(profileId: string, code: string): Promise<SharingRecord> {
    return this.write(profileId, profileId, new Date(), (c) => ({ ...fields(c), lastError: code }));
  }

  // The only writer of sharing rows. One transaction over `profiles`, `meta` and `sharing`
  // checks that the target is the active profile and still the one in `meta`, so a
  // result that arrives after a profile switch can never be stored for another profile.
  private write(
    activeProfileId: string,
    profileId: string,
    now: Date,
    next: (current: SharingRecord) => SharingFields,
  ): Promise<SharingRecord> {
    return transact(this.db, ["profiles", "meta", "sharing"], "readwrite", async (t) => {
      if (profileId !== activeProfileId) throw new SharingRejected("profile");
      const profile = Profile.safeParse(await request(t.objectStore("profiles").get(activeProfileId)));
      if (!profile.success) throw new SharingRejected("profile");
      const meta = (await request(t.objectStore("meta").get("activeProfileId"))) as { value?: string | null } | undefined;
      if (meta?.value !== activeProfileId) throw new SharingRejected("profile");
      const store = t.objectStore("sharing");
      const prev = SharingRecord.safeParse(await request(store.get(profileId)));
      const current = prev.success && prev.data.profileId === profileId ? prev.data : null;
      const row = SharingRecord.safeParse({
        ...stamp(current, { now, deviceId: await getDeviceId(t) }),
        profileId,
        ...next(current ?? defaultRecord(profileId)),
      });
      if (!row.success) throw new SharingRejected("invalid");
      await request(store.put(row.data));
      return row.data;
    });
  }
}
