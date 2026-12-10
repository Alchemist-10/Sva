import { z } from "zod";
import { isLocalDate } from "@/lib/plan/dates";
import { CONTEXT_MAX, draftIssues, METRIC_MAX, type ObservationDraft, UNIT_MAX } from "@/lib/plan/observation";
import { getDeviceId, newId, request, StampFields, stamp, transact } from "./idb";
import { MeasurementTask } from "./plans";
import { Profile } from "./profiles";

const ACTIVE_KEY = "activeProfileId";
const finite = z.number().refine(Number.isFinite);

// A self-reported measurement (#24). valueRaw is the text as typed; value (one
// number) or values (two, "120/80" with mmHg) are parsed from it. The unit is
// the one the user chose or typed, never converted or inferred.
export const Observation = z
  .strictObject({
    ...StampFields,
    id: z.uuid(),
    profileId: z.uuid(),
    metric: z.string().min(1).max(METRIC_MAX),
    taskId: z.string().min(1).nullable(),
    valueRaw: z.string().min(1),
    value: finite.nullable(),
    values: z.tuple([finite, finite]).nullable(),
    unit: z.string().min(1).max(UNIT_MAX),
    measuredAt: z.iso.datetime(),
    measuredLocalDate: z.string().refine(isLocalDate),
    context: z.string().min(1).max(CONTEXT_MAX).nullable(),
    source: z.literal("self_reported"),
    recordedAt: z.iso.datetime(),
  })
  .refine((o) => (o.value === null) !== (o.values === null), "exactly one of value or values");
export type Observation = z.infer<typeof Observation>;

export class ObservationRejected extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = "ObservationRejected";
  }
}

export type RecordInput = { activeProfileId: string; draft: ObservationDraft; id?: string; now: Date };

export class ObservationRepository {
  constructor(private readonly db: IDBDatabase) {}

  // Newest measurement first.
  async list(profileId: string): Promise<Observation[]> {
    const rows = await transact(this.db, ["observations"], "readonly", (t) =>
      request(t.objectStore("observations").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows
      .flatMap((r) => {
        const o = Observation.safeParse(r);
        return o.success && o.data.profileId === profileId ? [o.data] : [];
      })
      .sort((a, b) => b.measuredAt.localeCompare(a.measuredAt) || b.recordedAt.localeCompare(a.recordedAt));
  }

  // The only writer of observations. One transaction re-checks the active
  // profile, the task (same profile, active), the draft and that the time is
  // not in the future. A repeated id writes nothing and returns the stored row.
  async record({ activeProfileId, draft, id = newId(), now }: RecordInput): Promise<{ observation: Observation; created: boolean }> {
    return transact(this.db, ["profiles", "meta", "measurementTasks", "observations"], "readwrite", async (t) => {
      const meta = (await request(t.objectStore("meta").get(ACTIVE_KEY))) as { value?: string | null } | undefined;
      if (meta?.value !== activeProfileId) throw new ObservationRejected("profile is not the active profile");
      const profile = Profile.safeParse(await request(t.objectStore("profiles").get(activeProfileId)));
      if (!profile.success) throw new ObservationRejected("profile does not exist");

      const store = t.objectStore("observations");
      const prev = await request(store.get(id));
      if (prev !== undefined) {
        const o = Observation.safeParse(prev);
        if (!o.success || o.data.profileId !== activeProfileId) throw new ObservationRejected("measurement belongs to another profile");
        return { observation: o.data, created: false };
      }

      if (draft.taskId !== null) {
        const task = MeasurementTask.safeParse(await request(t.objectStore("measurementTasks").get(draft.taskId)));
        if (!task.success || task.data.profileId !== activeProfileId) throw new ObservationRejected("measurement task belongs to another profile");
        if (task.data.status !== "active") throw new ObservationRejected("measurement task is not active");
        if (task.data.metric !== draft.metric) throw new ObservationRejected("measurement does not match the task");
      }
      const issues = draftIssues(draft, profile.data.timezone, now);
      if (issues.length) throw new ObservationRejected(issues[0]);

      const row = Observation.parse({
        ...stamp(null, { now, deviceId: await getDeviceId(t) }),
        id,
        profileId: activeProfileId,
        metric: draft.metric,
        taskId: draft.taskId,
        valueRaw: draft.valueRaw,
        value: draft.value,
        values: draft.values,
        unit: draft.unit,
        measuredAt: draft.measuredAt,
        measuredLocalDate: draft.measuredLocalDate,
        context: draft.context,
        source: "self_reported",
        recordedAt: now.toISOString(),
      });
      await request(store.add(row));
      return { observation: row, created: true };
    });
  }
}
