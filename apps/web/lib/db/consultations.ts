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
import { clearQuestionAnswers, type QuestionAnswer, updateQuestionAnswer } from "@/lib/consultation/questions";
import { getDeviceId, newId, request, stamp, transact } from "./idb";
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
    const now = this.now();
    const ts = now.toISOString();
    const consentId = newId(now.getTime());
    const built = buildDraft(input, true, consentId, ts);
    const consentBase = {
      id: consentId,
      profileId: input.profileId,
      consultationId: built.id,
      scope: "retain" as const,
      grantedAt: ts,
      revokedAt: null,
      policyVersion: RETENTION_POLICY_VERSION,
    };
    const revision = buildRevision(built, 1, input.segments, ts);
    const draft = await transact(this.db, [...STORES, "meta"], "readwrite", async (t) => {
      if (!(await isActive(t, input.profileId))) throw new Error(NOT_ACTIVE);
      const s = stamp(null, { now, deviceId: await getDeviceId(t) });
      const d = ConsultationDraft.parse({ ...built, ...s });
      await request(t.objectStore("consents").add(RetentionConsent.parse({ ...s, ...consentBase })));
      await request(t.objectStore("consultations").add(d));
      await request(t.objectStore("transcriptRevisions").add(revision));
      return d;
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
    const now = this.now();
    const ts = now.toISOString();
    return transact(this.db, ["consultations", "transcriptRevisions", "meta"], "readwrite", async (t) => {
      const d = await this.owned(t, profileId, id);
      if (!(await isActive(t, profileId))) throw new Error(NOT_ACTIVE);
      if (d.latestRevision !== expected) throw new DraftConflict();
      const rev = buildRevision(d, expected + 1, segments, ts);
      await request(t.objectStore("transcriptRevisions").add(rev));
      const questions = clearQuestionAnswers(d.questions);
      await request(t.objectStore("consultations").put(ConsultationDraft.parse({ ...d, questions, latestRevision: rev.revision, ...stamp(d, { now, deviceId: await getDeviceId(t) }) })));
      return rev;
    });
  }

  async setQuestionAnswer(profileId: string, id: string, expected: number, questionId: string, answer: QuestionAnswer) {
    return transact(this.db, ["consultations", "transcriptRevisions", "meta"], "readwrite", async (t) => {
      const draft = await this.owned(t, profileId, id);
      if (!(await isActive(t, profileId))) throw new Error(NOT_ACTIVE);
      if (draft.latestRevision !== expected) throw new DraftConflict();
      const revision = StoredRevision.parse(await request(t.objectStore("transcriptRevisions").get([id, expected])));
      if (revision.profileId !== profileId) throw new DraftNotFound();
      const questions = updateQuestionAnswer(draft.questions ?? [], revision.segments, questionId, answer);
      const updated = ConsultationDraft.parse({ ...draft, questions, ...stamp(draft, { now: this.now(), deviceId: await getDeviceId(t) }) });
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
