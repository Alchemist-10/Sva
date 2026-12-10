import { z } from "zod";
import { isLocalDate, localDateIn } from "@/lib/plan/dates";
import { MAX_SYMPTOM_CHARS, type SymptomDraft } from "@/lib/plan/symptom";
import { isUrgent } from "@/lib/plan/urgent";
import { getDeviceId, newId, request, StampFields, stamp, transact } from "./idb";
import { Profile } from "./profiles";

// A self-reported symptom (#25, SPEC SymptomNote): the user's exact words and their stated onset. Never interpreted.
export const StoredSymptom = z.strictObject({
  ...StampFields,
  id: z.uuid(),
  profileId: z.uuid(),
  description: z.string().trim().min(1).max(MAX_SYMPTOM_CHARS),
  onset: z.strictObject({ raw: z.string().min(1), localDate: z.string().refine(isLocalDate).nullable() }),
  recordedAt: z.iso.datetime(),
  source: z.literal("self_reported"),
});
export type StoredSymptom = z.infer<typeof StoredSymptom>;

export class SymptomRejected extends Error {
  constructor(readonly reason: "urgent" | "profile" | "invalid") {
    super(reason);
    this.name = "SymptomRejected";
  }
}

export type RecordInput = { activeProfileId: string; draft: SymptomDraft; id?: string; now: Date };

export class SymptomRepository {
  constructor(private readonly db: IDBDatabase) {}

  async list(profileId: string): Promise<StoredSymptom[]> {
    const rows = await transact(this.db, ["symptoms"], "readonly", (t) =>
      request(t.objectStore("symptoms").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows
      .flatMap((r) => {
        const p = StoredSymptom.safeParse(r);
        return p.success && p.data.profileId === profileId ? [p.data] : [];
      })
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || a.id.localeCompare(b.id));
  }

  // The only writer of symptoms. Urgent wording is rejected even if the UI check was
  // bypassed, so it can never be stored. One transaction re-checks that the profile is
  // still the active one and that the onset is not after today in its time zone. A
  // repeated id writes nothing and returns the stored record unchanged.
  async record({ activeProfileId, draft, id = newId(), now }: RecordInput): Promise<{ symptom: StoredSymptom; created: boolean }> {
    if (isUrgent(draft.description)) throw new SymptomRejected("urgent");
    return transact(this.db, ["profiles", "meta", "symptoms"], "readwrite", async (t) => {
      const profile = Profile.safeParse(await request(t.objectStore("profiles").get(activeProfileId)));
      if (!profile.success) throw new SymptomRejected("profile");
      const meta = (await request(t.objectStore("meta").get("activeProfileId"))) as { value?: string | null } | undefined;
      if (meta?.value !== activeProfileId) throw new SymptomRejected("profile");
      const store = t.objectStore("symptoms");
      const prev = StoredSymptom.safeParse(await request(store.get(id)));
      if (prev.success) {
        if (prev.data.profileId !== activeProfileId) throw new SymptomRejected("profile");
        return { symptom: prev.data, created: false };
      }
      const row = StoredSymptom.safeParse({
        ...stamp(null, { now, deviceId: await getDeviceId(t) }),
        id,
        profileId: activeProfileId,
        description: draft.description,
        onset: { raw: draft.onset.raw, localDate: draft.onset.localDate },
        recordedAt: now.toISOString(),
        source: "self_reported",
      });
      if (!row.success) throw new SymptomRejected("invalid");
      const d = row.data.onset.localDate;
      if (d && d > localDateIn(now, profile.data.timezone)) throw new SymptomRejected("invalid");
      await request(store.add(row.data));
      return { symptom: row.data, created: true };
    });
  }
}
