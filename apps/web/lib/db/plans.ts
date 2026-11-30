import { CandidateRecord, ConsultationReview, type TranscriptRevision } from "@sva/contracts";
import { z } from "zod";
import { ConsultationDraft, StoredRevision } from "@/lib/consultation/model";
import { MED_FIELDS } from "@/lib/plan/medication";
import { Profile } from "./profiles";
import { request, transact } from "./idb";

const Quantity = z.strictObject({ value: z.number().positive(), unit: z.string().min(1), raw: z.string().min(1) });

export const MedicationPlan = z.strictObject({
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
  status: z.literal("active"),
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

  // Validates everything and writes the applied candidate + plan in ONE transaction.
  // Repeating the same confirmation returns the existing plan and writes nothing.
  async applyMedication({ activeProfileId, record, transcript }: ApplyInput): Promise<{ plan: MedicationPlan; created: boolean }> {
    const ts = this.now().toISOString();
    const stores = ["profiles", "consultations", "transcriptRevisions", "candidates", "medicationPlans"] as const;
    return transact(this.db, [...stores], "readwrite", async (t) => {
      const rec = CandidateRecord.safeParse(record);
      if (!rec.success) throw new ApplyRejected(rec.error.issues[0]?.message ?? "invalid candidate");
      const r = rec.data;
      if (r.state !== "verified" || r.proposal.kind !== "medication") throw new ApplyRejected("only a verified medication can be applied");
      if (r.profileId !== activeProfileId) throw new ApplyRejected("candidate belongs to another profile");
      if (!Profile.safeParse(await request(t.objectStore("profiles").get(r.profileId))).success)
        throw new ApplyRejected("profile does not exist");

      const id = planIdFor(r.proposal.id, r.version);
      const existing = MedicationPlan.safeParse(await request(t.objectStore("medicationPlans").get(id)));
      if (existing.success) return { plan: existing.data, created: false };

      const stored = CandidateRecord.safeParse(await request(t.objectStore("candidates").get(r.proposal.id)));
      if (stored.success && (stored.data.version > r.version || stored.data.state === "applied"))
        throw new ApplyRejected("candidate version is stale");

      const evRev = r.proposal.name.evidence?.revision;
      let source: TranscriptRevision | null = null;
      let retained = false;
      const draft = ConsultationDraft.safeParse(await request(t.objectStore("consultations").get(r.consultationId)));
      if (draft.success) {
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

      const p = r.proposal;
      const plan = MedicationPlan.parse({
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
        provenance: {
          transcriptRetained: retained,
          quotes: MED_FIELDS.flatMap((k) => {
            const e = p[k].evidence;
            return e ? [{ field: k, quote: e.quote, segmentId: e.segmentId, startChar: e.startChar, endChar: e.endChar }] : [];
          }),
        },
        createdAt: ts,
      });
      await request(t.objectStore("candidates").put({ ...r, state: "applied" }));
      await request(t.objectStore("medicationPlans").add(plan));
      return { plan, created: true };
    });
  }
}
