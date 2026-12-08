import type { TranscriptSegment } from "@sva/contracts";
import {
  buildDraft,
  buildRevision,
  ConsultationDraft,
  DraftConflict,
  DraftNotFound,
  type DraftStore,
  type NewDraft,
  RETENTION_POLICY_VERSION,
  RetentionConsent,
  StoredRevision,
} from "@/lib/consultation/model";
import { updateQuestionAnswer } from "@/lib/consultation/questions";
import { request, transact } from "./idb";
import { isActive } from "./profiles";

const STORES = ["consultations", "transcriptRevisions", "consents"] as const;
// Every write re-checks that its profile is still the active one, so a write that settles after a profile switch fails (#26, #71).
const NOT_ACTIVE = "profile is not the active profile";

// Retained drafts: created only with an explicit retention consent. Revisions are add-only.
export class ConsultationRepository implements DraftStore {
  readonly retained = true;

  constructor(
    private readonly db: IDBDatabase,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async create(input: NewDraft) {
    const ts = this.now().toISOString();
    const consentId = crypto.randomUUID();
    const draft = buildDraft(input, true, consentId, ts);
    const consent = RetentionConsent.parse({
      id: consentId,
      profileId: input.profileId,
      consultationId: draft.id,
      scope: "retain",
      grantedAt: ts,
      revokedAt: null,
      policyVersion: RETENTION_POLICY_VERSION,
    });
    const revision = buildRevision(draft, 1, input.segments, ts);
    await transact(this.db, [...STORES, "meta"], "readwrite", async (t) => {
      if (!(await isActive(t, input.profileId))) throw new Error(NOT_ACTIVE);
      await request(t.objectStore("consents").add(consent));
      await request(t.objectStore("consultations").add(draft));
      await request(t.objectStore("transcriptRevisions").add(revision));
    });
    return { draft, revision };
  }

  async list(profileId: string): Promise<ConsultationDraft[]> {
    const rows = await transact(this.db, ["consultations"], "readonly", (t) =>
      request(t.objectStore("consultations").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows
      .flatMap((r) => {
        const p = ConsultationDraft.safeParse(r);
        return p.success ? [p.data] : [];
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private async owned(t: IDBTransaction, profileId: string, id: string): Promise<ConsultationDraft> {
    const d = ConsultationDraft.safeParse(await request(t.objectStore("consultations").get(id)));
    if (!d.success || d.data.profileId !== profileId) throw new DraftNotFound();
    return d.data;
  }

  async revisions(profileId: string, id: string): Promise<StoredRevision[]> {
    return transact(this.db, ["consultations", "transcriptRevisions"], "readonly", async (t) => {
      await this.owned(t, profileId, id);
      const rows = (await request(
        t.objectStore("transcriptRevisions").index("consultationId").getAll(id),
      )) as unknown[];
      return rows
        .flatMap((r) => {
          const p = StoredRevision.safeParse(r);
          return p.success && p.data.profileId === profileId ? [p.data] : [];
        })
        .sort((a, b) => a.revision - b.revision);
    });
  }

  async addRevision(profileId: string, id: string, expected: number, segments: TranscriptSegment[]) {
    const ts = this.now().toISOString();
    return transact(this.db, ["consultations", "transcriptRevisions", "meta"], "readwrite", async (t) => {
      const d = await this.owned(t, profileId, id);
      if (!(await isActive(t, profileId))) throw new Error(NOT_ACTIVE);
      if (d.latestRevision !== expected) throw new DraftConflict();
      const rev = buildRevision(d, expected + 1, segments, ts);
      await request(t.objectStore("transcriptRevisions").add(rev));
      const questions = d.questions?.map((question) => ({ ...question, answerSegmentId: null }));
      await request(t.objectStore("consultations").put(ConsultationDraft.parse({ ...d, questions, latestRevision: rev.revision, updatedAt: ts })));
      return rev;
    });
  }

  async setQuestionAnswer(profileId: string, id: string, expected: number, questionId: string, answerSegmentId: string | null) {
    return transact(this.db, ["consultations", "transcriptRevisions", "meta"], "readwrite", async (t) => {
      const draft = await this.owned(t, profileId, id);
      if (!(await isActive(t, profileId))) throw new Error(NOT_ACTIVE);
      if (draft.latestRevision !== expected) throw new DraftConflict();
      const revision = StoredRevision.parse(await request(t.objectStore("transcriptRevisions").get([id, expected])));
      if (revision.profileId !== profileId) throw new DraftNotFound();
      const questions = updateQuestionAnswer(draft.questions ?? [], revision.segments, questionId, answerSegmentId);
      const updated = ConsultationDraft.parse({ ...draft, questions, updatedAt: this.now().toISOString() });
      await request(t.objectStore("consultations").put(updated));
      return updated;
    });
  }

  // Cancel: removes the draft, every revision and its retention consent in one transaction.
  async discard(profileId: string, id: string): Promise<void> {
    await transact(this.db, [...STORES, "meta"], "readwrite", async (t) => {
      const d = await this.owned(t, profileId, id);
      if (!(await isActive(t, profileId))) throw new Error(NOT_ACTIVE);
      const keys = await request(t.objectStore("transcriptRevisions").index("consultationId").getAllKeys(id));
      for (const k of keys) await request(t.objectStore("transcriptRevisions").delete(k));
      if (d.consentId) await request(t.objectStore("consents").delete(d.consentId));
      await request(t.objectStore("consultations").delete(id));
    });
  }
}
