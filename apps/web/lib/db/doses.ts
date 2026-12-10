import { z } from "zod";
import { localDateIn } from "@/lib/plan/dates";
import { type DoseReport, type DoseSnooze, todaysOccurrences } from "@/lib/plan/occurrences";
import { getDeviceId, request, StampFields, stamp, transact } from "./idb";
import { MedicationPlan } from "./plans";
import { isActive, Profile } from "./profiles";
import { SNOOZE_MINUTES, SNOOZE_PREVIEW_MAX_MS, type SnoozeInput, SnoozeRejected, StoredSnooze } from "./snoozes";

// Read loosely so every stored report shows its state; written only by `report` below.
const Report = z.object({ id: z.string(), profileId: z.uuid(), status: z.enum(["taken", "skipped"]) });
// A self-reported event (#22), not observed ingestion.
export const StoredReport = z.strictObject({
  ...StampFields,
  id: z.string().min(1),
  profileId: z.uuid(),
  planId: z.string().min(1),
  date: z.string(),
  slot: z.string().min(1),
  status: z.enum(["taken", "skipped"]),
  loggedAt: z.iso.datetime(),
  selfReported: z.literal(true),
  source: z.literal("manual"),
  // Set when a correction (#14) moved today's report from the previous version with the same slot.
  carriedFrom: z.string().min(1).optional(),
});
export type StoredReport = z.infer<typeof StoredReport>;

export class ReportRejected extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = "ReportRejected";
  }
}

export type ReportInput = { activeProfileId: string; occurrenceId: string; status: "taken" | "skipped"; now: Date };

// Occurrence ids are "<planId>:<YYYY-MM-DD>:<slot>"; plan ids and clock slots contain colons too.
const parseOccurrence = (id: string) => {
  const m = /^(.+?):(\d{4}-\d{2}-\d{2}):(.+)$/.exec(id);
  return m ? { planId: m[1], date: m[2], slot: m[3] } : null;
};
const Pref = z.strictObject({ ...StampFields, key: z.string(), profileId: z.uuid(), planId: z.string(), slot: z.string(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) });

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
    await transact(this.db, ["meta", "medicationPlans", "reminderPrefs"], "readwrite", async (t) => {
      const plan = (await request(t.objectStore("medicationPlans").get(planId))) as { profileId?: string } | undefined;
      if (!plan || plan.profileId !== profileId) throw new Error("plan belongs to another profile");
      if (!(await isActive(t, profileId))) throw new Error("profile is not the active profile");
      const prev = Pref.safeParse(await request(t.objectStore("reminderPrefs").get(pref.key)));
      const s = stamp(prev.success ? prev.data : null, { now: new Date(), deviceId: await getDeviceId(t) });
      await request(t.objectStore("reminderPrefs").put(Pref.parse({ ...s, ...pref })));
    });
  }

  // The only writer of dose reports. One transaction re-checks that the occurrence
  // is today's (profile time zone) for an active plan of the active profile, so a
  // preview left open past midnight, across a plan change or a profile switch is
  // rejected. A repeated report writes nothing and returns the stored one unchanged.
  async report({ activeProfileId, occurrenceId, status, now }: ReportInput): Promise<{ report: DoseReport; created: boolean }> {
    return transact(this.db, ["profiles", "meta", "medicationPlans", "doseReports"], "readwrite", async (t) => {
      const o = parseOccurrence(occurrenceId);
      if (!o) throw new ReportRejected("unknown dose");
      const plan = MedicationPlan.safeParse(await request(t.objectStore("medicationPlans").get(o.planId)));
      if (!plan.success) throw new ReportRejected("unknown dose");
      if (plan.data.profileId !== activeProfileId) throw new ReportRejected("dose belongs to another profile");
      if (plan.data.status !== "active") throw new ReportRejected("plan is no longer active");
      const profile = Profile.safeParse(await request(t.objectStore("profiles").get(activeProfileId)));
      if (!profile.success) throw new ReportRejected("profile does not exist");
      if (!(await isActive(t, activeProfileId))) throw new ReportRejected("profile is not the active profile");
      if (!todaysOccurrences([plan.data], [], {}, now, profile.data.timezone).some((x) => x.id === occurrenceId))
        throw new ReportRejected("dose is not in today's schedule");
      const store = t.objectStore("doseReports");
      const prev = Report.safeParse(await request(store.get(occurrenceId)));
      if (prev.success) return { report: { id: prev.data.id, profileId: prev.data.profileId, status: prev.data.status }, created: false };
      const row = StoredReport.parse({ ...stamp(null, { now, deviceId: await getDeviceId(t) }), id: occurrenceId, profileId: activeProfileId, planId: o.planId, date: o.date, slot: o.slot, status, loggedAt: now.toISOString(), selfReported: true, source: "manual" });
      await request(store.add(row));
      return { report: { id: row.id, profileId: row.profileId, status: row.status }, created: true };
    });
  }

  async snoozes(profileId: string): Promise<DoseSnooze[]> {
    const rows = await transact(this.db, ["snoozes"], "readonly", (t) =>
      request(t.objectStore("snoozes").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows.flatMap((r) => {
      const p = StoredSnooze.safeParse(r);
      return p.success && p.data.profileId === profileId ? [{ id: p.data.id, until: p.data.until }] : [];
    });
  }

  // The only writer of snoozes (#23). Same re-derivation as `report`, plus: not
  // reported yet, `until` is exactly the previewed choice, still ahead, before
  // local midnight, and the preview is at most 5 minutes old. Replaying the same
  // snooze writes nothing; a different choice replaces the old snooze. The plan,
  // its medical timing and the reminder preference are never touched.
  async snooze({ activeProfileId, occurrenceId, minutes, until, previewedAt, now }: SnoozeInput): Promise<{ snooze: StoredSnooze; created: boolean }> {
    return transact(this.db, ["profiles", "meta", "medicationPlans", "doseReports", "snoozes"], "readwrite", async (t) => {
      const o = parseOccurrence(occurrenceId);
      if (!o) throw new SnoozeRejected("unknown dose");
      const plan = MedicationPlan.safeParse(await request(t.objectStore("medicationPlans").get(o.planId)));
      if (!plan.success) throw new SnoozeRejected("unknown dose");
      if (plan.data.profileId !== activeProfileId) throw new SnoozeRejected("dose belongs to another profile");
      if (plan.data.status !== "active") throw new SnoozeRejected("plan is no longer active");
      const profile = Profile.safeParse(await request(t.objectStore("profiles").get(activeProfileId)));
      if (!profile.success) throw new SnoozeRejected("profile does not exist");
      if (!(await isActive(t, activeProfileId))) throw new SnoozeRejected("profile is not the active profile");
      const tz = profile.data.timezone;
      if (!todaysOccurrences([plan.data], [], {}, now, tz).some((x) => x.id === occurrenceId)) throw new SnoozeRejected("dose is not in today's schedule");
      if ((await request(t.objectStore("doseReports").get(occurrenceId))) !== undefined) throw new SnoozeRejected("dose is already reported");
      if (!(SNOOZE_MINUTES as readonly number[]).includes(minutes)) throw new SnoozeRejected("not a snooze choice");
      const age = now.getTime() - previewedAt.getTime();
      if (Number.isNaN(age) || age < 0 || age > SNOOZE_PREVIEW_MAX_MS) throw new SnoozeRejected("preview expired");
      const end = Date.parse(until);
      if (end !== previewedAt.getTime() + minutes * 60_000 || end <= now.getTime()) throw new SnoozeRejected("snooze time does not match the preview");
      if (localDateIn(new Date(end), tz) !== o.date) throw new SnoozeRejected("snooze ends after midnight");
      const store = t.objectStore("snoozes");
      const prev = StoredSnooze.safeParse(await request(store.get(occurrenceId)));
      if (prev.success && prev.data.profileId === activeProfileId && Date.parse(prev.data.until) === end) return { snooze: prev.data, created: false };
      const mine = prev.success && prev.data.profileId === activeProfileId ? prev.data : null;
      const row = StoredSnooze.parse({
        ...stamp(mine, { now, deviceId: await getDeviceId(t) }),
        id: occurrenceId,
        profileId: activeProfileId,
        planId: o.planId,
        date: o.date,
        slot: o.slot,
        minutes,
        until: new Date(end).toISOString(),
        createdAt: now.toISOString(),
      });
      await request(store.put(row));
      return { snooze: row, created: true };
    });
  }
}
