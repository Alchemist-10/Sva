import { z } from "zod";
import type { DoseReport } from "@/lib/plan/occurrences";
import { request, transact } from "./idb";

// Written by adherence reporting (#22); read here to show reported states.
const Report = z.object({ id: z.string(), profileId: z.uuid(), status: z.enum(["taken", "skipped"]) });
const Pref = z.strictObject({ key: z.string(), profileId: z.uuid(), planId: z.string(), slot: z.string(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) });

export class DoseRepository {
  constructor(private readonly db: IDBDatabase) {}

  async reports(profileId: string): Promise<DoseReport[]> {
    const rows = await transact(this.db, ["doseReports"], "readonly", (t) =>
      request(t.objectStore("doseReports").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows.flatMap((r) => {
      const p = Report.safeParse(r);
      return p.success ? [{ id: p.data.id, profileId: p.data.profileId, status: p.data.status }] : [];
    });
  }

  // Map of "<planId>:<slot>" -> chosen reminder time for meal-relative doses.
  async reminderPrefs(profileId: string): Promise<Record<string, string>> {
    const rows = await transact(this.db, ["reminderPrefs"], "readonly", (t) =>
      request(t.objectStore("reminderPrefs").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return Object.fromEntries(rows.flatMap((r) => {
      const p = Pref.safeParse(r);
      return p.success ? [[p.data.key, p.data.time]] : [];
    }));
  }

  // A reminder preference only; it never changes the plan or its medical timing.
  async setReminder(profileId: string, planId: string, slot: string, time: string): Promise<void> {
    const pref = Pref.parse({ key: `${planId}:${slot}`, profileId, planId, slot, time });
    await transact(this.db, ["medicationPlans", "reminderPrefs"], "readwrite", async (t) => {
      const plan = (await request(t.objectStore("medicationPlans").get(planId))) as { profileId?: string } | undefined;
      if (!plan || plan.profileId !== profileId) throw new Error("plan belongs to another profile");
      await request(t.objectStore("reminderPrefs").put(pref));
    });
  }
}
