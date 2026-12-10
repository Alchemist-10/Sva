import { CandidateRecord, ConsultationReview, proposalEvidence, type TranscriptRevision } from "@sva/contracts";
import { z } from "zod";
import { ConsultationDraft, StoredRevision } from "@/lib/consultation/model";
import { isLocalDate, localDateIn } from "@/lib/plan/dates";
import { FU_FIELDS, type Relative, resolveRelative } from "@/lib/plan/followup";
import { MS_FIELDS, WEEKLY_PENDING } from "@/lib/plan/measurement";
import { MED_FIELDS } from "@/lib/plan/medication";
import { occurrenceId, slotsFor, todaysOccurrences } from "@/lib/plan/occurrences";
import { isActive, Profile } from "./profiles";
import { getDeviceId, request, StampFields, stamp, transact } from "./idb";
import { StoredSnooze } from "./snoozes";

const Quantity = z.strictObject({ value: z.number().positive(), unit: z.string().min(1), raw: z.string().min(1) });

export const MedicationPlan = z.strictObject({
  ...StampFields,
  id: z.string().min(1),
  profileId: z.uuid(),
  candidateId: z.uuid(),
  candidateVersion: z.number().int().min(1),
  consultationId: z.uuid(),
  transcriptRevision: z.number().int().min(1),
  nameRaw: z.string().min(1),
  strength: Quantity.nullable(),
  dose: Quantity,
  frequency: z.enum(["daily", "twice_daily", "weekly"]),
  weekday: z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]).nullable(),
  mealTiming: z.strictObject({ relation: z.enum(["before", "after", "with"]), meal: z.enum(["breakfast", "lunch", "dinner", "food"]) }).nullable(),
  explicitTimes: z.array(z.string()).nullable(),
  startDate: z.string().nullable(),
  endDate: z.null(),
  // "superseded" is written by corrections (#14); only active plans produce doses.
  status: z.enum(["active", "superseded"]),
  // Set only on a superseded row: when it was retired and the plan id that replaced it.
  supersededAt: z.iso.datetime().optional(),
  supersededBy: z.string().min(1).optional(),
  verification: z.strictObject({
    method: z.enum(["prescription_checked", "clinician_confirmed"]),
    verifiedAt: z.string(),
    attestedFields: z.array(z.string()),
  }),
  // Provenance kept with the plan (proposal on #6): only the exact quotes for its own fields.
  provenance: z.strictObject({
    transcriptRetained: z.boolean(),
    quotes: z.array(z.strictObject({ field: z.string(), quote: z.string(), segmentId: z.uuid(), startChar: z.number(), endChar: z.number() })),
  }),
  createdAt: z.iso.datetime(),
});
export type MedicationPlan = z.infer<typeof MedicationPlan>;

const Quote = z.strictObject({ field: z.string(), quote: z.string(), segmentId: z.uuid(), startChar: z.number(), endChar: z.number() });

export const FollowUp = z.strictObject({
  ...StampFields,
  id: z.string().min(1),
  profileId: z.uuid(),
  candidateId: z.uuid(),
  candidateVersion: z.number().int().min(1),
  consultationId: z.uuid(),
  transcriptRevision: z.number().int().min(1),
  localDate: z.string().refine(isLocalDate),
  localTime: z.string().nullable(),
  facility: z.string().nullable(),
  // Only "reminder" is created here; a booking needs verified booking evidence.
  status: z.enum(["reminder", "confirmed_booking", "completed", "cancelled"]),
  resolvedFrom: z
    .strictObject({ consultationDate: z.string().refine(isLocalDate), amount: z.number().int().positive(), unit: z.enum(["days", "weeks"]) })
    .nullable(),
  verification: z.strictObject({
    method: z.enum(["prescription_checked", "clinician_confirmed"]),
    verifiedAt: z.string(),
    attestedFields: z.array(z.string()),
  }),
  provenance: z.strictObject({ transcriptRetained: z.boolean(), quotes: z.array(Quote) }),
  createdAt: z.iso.datetime(),
});
export type FollowUp = z.infer<typeof FollowUp>;

// No unit or target: the contract has none and they are never invented.
export const MeasurementTask = z.strictObject({
  ...StampFields,
  id: z.string().min(1),
  profileId: z.uuid(),
  candidateId: z.uuid(),
  candidateVersion: z.number().int().min(1),
  consultationId: z.uuid(),
  transcriptRevision: z.number().int().min(1),
  metric: z.string().min(1),
  frequency: z.enum(["daily", "twice_daily"]),
  timing: z.string().nullable(),
  status: z.literal("active"),
  verification: z.strictObject({
    method: z.enum(["prescription_checked", "clinician_confirmed"]),
    verifiedAt: z.string(),
    attestedFields: z.array(z.string()),
  }),
  provenance: z.strictObject({ transcriptRetained: z.boolean(), quotes: z.array(Quote) }),
  createdAt: z.iso.datetime(),
});
export type MeasurementTask = z.infer<typeof MeasurementTask>;

export class ApplyRejected extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = "ApplyRejected";
  }
}

export const planIdFor = (candidateId: string, version: number) => `${candidateId}:v${version}`;

type ApplyInput = {
  activeProfileId: string;
  record: CandidateRecord;
  // Session-only drafts pass their in-memory transcript; retained drafts are read from storage.
  transcript: TranscriptRevision | null;
};

type FollowUpInput = ApplyInput & {
  relative: (Relative & { consultationDate: string }) | null;
  // Creation time of a session-only draft; retained drafts are read from storage.
  consultationAt: string | null;
};

type Checked = { r: CandidateRecord; id: string; source: TranscriptRevision; retained: boolean; timezone: string; consultationAt: string | null };

const quotesOf = (p: Record<string, unknown>, fields: readonly string[]) =>
  fields.flatMap((k) => {
    const e = (p[k] as { evidence: { quote: string; segmentId: string; startChar: number; endChar: number } | null }).evidence;
    return e ? [{ field: k, quote: e.quote, segmentId: e.segmentId, startChar: e.startChar, endChar: e.endChar }] : [];
  });

export class PlanRepository {
  constructor(
    private readonly db: IDBDatabase,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listActive(profileId: string): Promise<MedicationPlan[]> {
    const rows = await transact(this.db, ["medicationPlans"], "readonly", (t) =>
      request(t.objectStore("medicationPlans").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows
      .flatMap((r) => {
        const p = MedicationPlan.safeParse(r);
        return p.success && p.data.status === "active" ? [p.data] : [];
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  // Every stored version, including superseded ones, so the adherence strip can show earlier plans.
  async listVersions(profileId: string): Promise<MedicationPlan[]> {
    const rows = await transact(this.db, ["medicationPlans"], "readonly", (t) =>
      request(t.objectStore("medicationPlans").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows
      .flatMap((r) => {
        const p = MedicationPlan.safeParse(r);
        return p.success ? [p.data] : [];
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async listFollowUps(profileId: string): Promise<FollowUp[]> {
    const rows = await transact(this.db, ["followUps"], "readonly", (t) =>
      request(t.objectStore("followUps").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows
      .flatMap((r) => {
        const f = FollowUp.safeParse(r);
        return f.success && f.data.status !== "cancelled" ? [f.data] : [];
      })
      .sort((a, b) => a.localDate.localeCompare(b.localDate) || a.createdAt.localeCompare(b.createdAt));
  }

  async listMeasurementTasks(profileId: string): Promise<MeasurementTask[]> {
    const rows = await transact(this.db, ["measurementTasks"], "readonly", (t) =>
      request(t.objectStore("measurementTasks").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows
      .flatMap((r) => {
        const m = MeasurementTask.safeParse(r);
        return m.success && m.data.status === "active" ? [m.data] : [];
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  // Shared checks for every apply, run inside the caller's transaction. Returns
  // { existing } when this exact version was already applied, so the caller
  // returns that row and writes nothing.
  private async check(
    t: IDBTransaction,
    { activeProfileId, record, transcript }: ApplyInput,
    kind: "medication" | "follow_up" | "measurement_task",
    target: "medicationPlans" | "followUps" | "measurementTasks",
    correcting = false,
  ): Promise<{ existing: unknown } | Checked> {
    const rec = CandidateRecord.safeParse(record);
    if (!rec.success) throw new ApplyRejected(rec.error.issues[0]?.message ?? "invalid candidate");
    const r = rec.data;
    if (r.state !== "verified" || r.proposal.kind !== kind) throw new ApplyRejected(`only a verified ${kind.replace("_", "-")} can be applied`);
    if (r.profileId !== activeProfileId) throw new ApplyRejected("candidate belongs to another profile");
    const profile = Profile.safeParse(await request(t.objectStore("profiles").get(r.profileId)));
    if (!profile.success) throw new ApplyRejected("profile does not exist");
    if (!(await isActive(t, r.profileId))) throw new ApplyRejected("profile is not the active profile");

    const id = planIdFor(r.proposal.id, r.version);
    const existing = await request(t.objectStore(target).get(id));
    if (existing !== undefined) {
      if ((existing as { status?: unknown }).status === "superseded") throw new ApplyRejected("candidate version is stale");
      return { existing };
    }

    // A higher version of an applied candidate is accepted only as a correction (exactly one version up).
    const stored = CandidateRecord.safeParse(await request(t.objectStore("candidates").get(r.proposal.id)));
    if (correcting) {
      if (!stored.success || stored.data.state !== "applied" || r.version !== stored.data.version + 1)
        throw new ApplyRejected("candidate version is stale");
    } else if (stored.success && (stored.data.version > r.version || stored.data.state === "applied"))
      throw new ApplyRejected("candidate version is stale");

    const evRev = proposalEvidence(r.proposal)[0]?.revision;
    let source: TranscriptRevision | null = null;
    let retained = false;
    let consultationAt: string | null = null;
    const draft = ConsultationDraft.safeParse(await request(t.objectStore("consultations").get(r.consultationId)));
    if (draft.success) {
      consultationAt = draft.data.createdAt;
      if (draft.data.profileId !== r.profileId) throw new ApplyRejected("consultation belongs to another profile");
      if (draft.data.latestRevision !== evRev) throw new ApplyRejected("evidence is not from the current transcript revision");
      const row = StoredRevision.safeParse(await request(t.objectStore("transcriptRevisions").get([r.consultationId, evRev])));
      if (!row.success) throw new ApplyRejected("transcript revision not found");
      const { consultationId, profileId, revision, source: src, locale, segments } = row.data;
      source = { consultationId, profileId, revision, source: src, locale, segments };
      retained = true;
    } else {
      source = transcript;
    }
    if (!source) throw new ApplyRejected("transcript not available");
    const review = ConsultationReview.safeParse({ consultationId: r.consultationId, profileId: r.profileId, transcript: source, candidates: [r] });
    if (!review.success) throw new ApplyRejected(review.error.issues[0]?.message ?? "evidence check failed");
    return { r, id, source, retained, timezone: profile.data.timezone, consultationAt };
  }

  // Validates everything and writes the applied candidate + plan in ONE transaction.
  // Repeating the same confirmation returns the existing plan and writes nothing.
  async applyMedication(input: ApplyInput): Promise<{ plan: MedicationPlan; created: boolean }> {
    const ts = this.now().toISOString();
    const stores = ["profiles", "meta", "consultations", "transcriptRevisions", "candidates", "medicationPlans"] as const;
    return transact(this.db, [...stores], "readwrite", async (t) => {
      const c = await this.check(t, input, "medication", "medicationPlans");
      if ("existing" in c) return { plan: MedicationPlan.parse(c.existing), created: false };
      const plan = MedicationPlan.parse({ ...this.medicationPlan(c, ts), ...stamp(null, { now: new Date(ts), deviceId: await getDeviceId(t) }) });
      await request(t.objectStore("candidates").put({ ...c.r, state: "applied" }));
      await request(t.objectStore("medicationPlans").add(plan));
      return { plan, created: true };
    });
  }

  // Correction of an applied medication (#14): the record is a newly verified
  // version (stored version + 1). In ONE transaction the active plan of the
  // previous version is marked superseded (row kept as history), the candidate
  // is stored as applied with the new version and the new plan is added.
  // Repeating the same correction returns the existing plan and writes nothing.
  async correctMedication(input: ApplyInput): Promise<{ plan: MedicationPlan; replaced: MedicationPlan | null; created: boolean }> {
    if (!(input.record.version > 1)) throw new ApplyRejected("candidate version is stale");
    const ts = this.now().toISOString();
    const stores = ["profiles", "meta", "consultations", "transcriptRevisions", "candidates", "medicationPlans", "doseReports", "reminderPrefs", "snoozes"] as const;
    return transact(this.db, [...stores], "readwrite", async (t) => {
      const c = await this.check(t, input, "medication", "medicationPlans", true);
      if ("existing" in c) return { plan: MedicationPlan.parse(c.existing), replaced: null, created: false };
      const { r, id, source } = c;
      const old = MedicationPlan.safeParse(await request(t.objectStore("medicationPlans").get(planIdFor(r.proposal.id, r.version - 1))));
      if (!old.success || old.data.status !== "active") throw new ApplyRejected("candidate version is stale");
      if (old.data.profileId !== r.profileId || old.data.consultationId !== r.consultationId)
        throw new ApplyRejected("candidate belongs to another profile");
      if (source.revision < old.data.transcriptRevision) throw new ApplyRejected("evidence is not from the current transcript revision");
      // The attestation must be new: one made before the old plan was applied belongs to the old values.
      if (!(Date.parse(r.verification!.verifiedAt) > Date.parse(old.data.createdAt)))
        throw new ApplyRejected("every critical field must be individually attested again for the correction");
      const deviceId = await getDeviceId(t);
      const plan = MedicationPlan.parse({ ...this.medicationPlan(c, ts), ...stamp(null, { now: new Date(ts), deviceId }) });
      const replaced = MedicationPlan.parse({ ...old.data, status: "superseded", supersededAt: ts, supersededBy: id, ...stamp(old.data, { now: new Date(ts), deviceId }) });
      await request(t.objectStore("medicationPlans").put(replaced));
      await request(t.objectStore("candidates").put({ ...r, state: "applied" }));
      await request(t.objectStore("medicationPlans").add(plan));
      await carrySameSlot(t, old.data, plan, this.now(), c.timezone);
      return { plan, replaced, created: true };
    });
  }

  private medicationPlan({ r, id, source, retained }: Checked, ts: string): MedicationPlan {
    if (r.proposal.kind !== "medication") throw new ApplyRejected("only a verified medication can be applied");
    const p = r.proposal;
    return MedicationPlan.parse({
      id,
      profileId: r.profileId,
      candidateId: p.id,
      candidateVersion: r.version,
      consultationId: r.consultationId,
      transcriptRevision: source.revision,
      nameRaw: p.name.value,
      strength: p.strength.value,
      dose: p.dose.value,
      frequency: p.frequency.value,
      weekday: p.weekday.value,
      mealTiming: p.mealTiming.value,
      explicitTimes: p.explicitTimes.value,
      startDate: p.startDate.value,
      endDate: null,
      status: "active",
      verification: r.verification,
      provenance: { transcriptRetained: retained, quotes: quotesOf(p, MED_FIELDS) },
      createdAt: ts,
    });
  }

  // Same rules as applyMedication. A relative date is re-resolved here from the
  // stated consultation date, which may not be after the day the draft was
  // created in the profile's time zone.
  async applyFollowUp(input: FollowUpInput): Promise<{ followUp: FollowUp; created: boolean }> {
    const ts = this.now().toISOString();
    const stores = ["profiles", "meta", "consultations", "transcriptRevisions", "candidates", "followUps"] as const;
    return transact(this.db, [...stores], "readwrite", async (t) => {
      const c = await this.check(t, input, "follow_up", "followUps");
      if ("existing" in c) return { followUp: FollowUp.parse(c.existing), created: false };
      const { r, id, source, retained, timezone } = c;
      if (r.proposal.kind !== "follow_up") throw new ApplyRejected("only a verified follow-up can be applied");
      const p = r.proposal;
      const rel = input.relative;
      if (rel) {
        const createdAt = c.consultationAt ?? input.consultationAt;
        if (!createdAt) throw new ApplyRejected("consultation date unknown");
        if (!isLocalDate(rel.consultationDate) || rel.consultationDate > localDateIn(createdAt, timezone))
          throw new ApplyRejected("relative date: consultation date is after the transcript was created");
        if (resolveRelative(rel.consultationDate, rel) !== p.date.value) throw new ApplyRejected("relative date does not match");
      }
      const followUp = FollowUp.parse({
        ...stamp(null, { now: new Date(ts), deviceId: await getDeviceId(t) }),
        id,
        profileId: r.profileId,
        candidateId: p.id,
        candidateVersion: r.version,
        consultationId: r.consultationId,
        transcriptRevision: source.revision,
        localDate: p.date.value,
        localTime: p.time.value,
        facility: p.facility.value,
        status: "reminder",
        resolvedFrom: rel ? { consultationDate: rel.consultationDate, amount: rel.amount, unit: rel.unit } : null,
        verification: r.verification,
        provenance: { transcriptRetained: retained, quotes: quotesOf(p, FU_FIELDS) },
        createdAt: ts,
      });
      await request(t.objectStore("candidates").put({ ...r, state: "applied" }));
      await request(t.objectStore("followUps").add(followUp));
      return { followUp, created: true };
    });
  }

  // Same rules as applyMedication; weekly stays pending (no weekday field).
  async applyMeasurement(input: ApplyInput): Promise<{ task: MeasurementTask; created: boolean }> {
    const ts = this.now().toISOString();
    const stores = ["profiles", "meta", "consultations", "transcriptRevisions", "candidates", "measurementTasks"] as const;
    return transact(this.db, [...stores], "readwrite", async (t) => {
      const c = await this.check(t, input, "measurement_task", "measurementTasks");
      if ("existing" in c) return { task: MeasurementTask.parse(c.existing), created: false };
      const { r, id, source, retained } = c;
      if (r.proposal.kind !== "measurement_task") throw new ApplyRejected("only a verified measurement task can be applied");
      const p = r.proposal;
      if (p.frequency.value === "weekly") throw new ApplyRejected(WEEKLY_PENDING);
      const task = MeasurementTask.parse({
        ...stamp(null, { now: new Date(ts), deviceId: await getDeviceId(t) }),
        id,
        profileId: r.profileId,
        candidateId: p.id,
        candidateVersion: r.version,
        consultationId: r.consultationId,
        transcriptRevision: source.revision,
        metric: p.metric.value,
        frequency: p.frequency.value,
        timing: p.timing.value,
        status: "active",
        verification: r.verification,
        provenance: { transcriptRetained: retained, quotes: quotesOf(p, MS_FIELDS) },
        createdAt: ts,
      });
      await request(t.objectStore("candidates").put({ ...r, state: "applied" }));
      await request(t.objectStore("measurementTasks").add(task));
      return { task, created: true };
    });
  }
}

// A correction (#14) keeps what the user already did for a slot the new version still has:
// the chosen reminder time, and today's report and snooze. Nothing moves when the slot changed;
// Today then shows the earlier report instead of a plain "Due" (earlierVersionReport).
async function carrySameSlot(t: IDBTransaction, old: MedicationPlan, plan: MedicationPlan, now: Date, timeZone: string) {
  const kept = new Set(slotsFor(plan).map((s) => s.slot));
  for (const { slot } of slotsFor(old)) {
    if (!kept.has(slot)) continue;
    const pref = (await request(t.objectStore("reminderPrefs").get(`${old.id}:${slot}`))) as Record<string, unknown> | undefined;
    if (pref && pref.profileId === plan.profileId) await request(t.objectStore("reminderPrefs").put({ ...pref, key: `${plan.id}:${slot}`, planId: plan.id }));
  }
  const today = new Set(todaysOccurrences([plan], [], {}, now, timeZone).map((o) => o.slot));
  for (const o of todaysOccurrences([old], [], {}, now, timeZone)) {
    if (!today.has(o.slot)) continue;
    const id = occurrenceId(plan.id, o.date, o.slot);
    const r = (await request(t.objectStore("doseReports").get(o.id))) as Record<string, unknown> | undefined;
    if (r && r.profileId === plan.profileId && (r.status === "taken" || r.status === "skipped"))
      await request(t.objectStore("doseReports").put({ ...r, id, planId: plan.id, carriedFrom: o.id }));
    const s = StoredSnooze.safeParse(await request(t.objectStore("snoozes").get(o.id)));
    if (s.success && s.data.profileId === plan.profileId) await request(t.objectStore("snoozes").put(StoredSnooze.parse({ ...s.data, id, planId: plan.id })));
  }
}
