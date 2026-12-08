import type { TranscriptSegment } from "@sva/contracts";
import {
  buildDraft,
  buildRevision,
  type ConsultationDraft,
  DraftConflict,
  DraftNotFound,
  type DraftStore,
  type NewDraft,
  type StoredRevision,
} from "./model";
import { updateQuestionAnswer } from "./questions";

// Session-only drafts (no retention consent). Lives in page memory; a reload,
// leaving the page or switching profile drops it. Nothing is written to storage.
export class MemoryDraftStore implements DraftStore {
  readonly retained = false;
  private readonly drafts = new Map<string, { draft: ConsultationDraft; revs: StoredRevision[] }>();

  constructor(private readonly now: () => Date = () => new Date()) {}

  async create(input: NewDraft) {
    const ts = this.now().toISOString();
    const draft = buildDraft(input, false, null, ts);
    const revision = buildRevision(draft, 1, input.segments, ts);
    this.drafts.set(draft.id, { draft, revs: [revision] });
    return { draft, revision };
  }

  async list(profileId: string) {
    return [...this.drafts.values()]
      .map((e) => e.draft)
      .filter((d) => d.profileId === profileId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private owned(profileId: string, id: string) {
    const e = this.drafts.get(id);
    if (!e || e.draft.profileId !== profileId) throw new DraftNotFound();
    return e;
  }

  async revisions(profileId: string, id: string) {
    return [...this.owned(profileId, id).revs];
  }

  async addRevision(profileId: string, id: string, expected: number, segments: TranscriptSegment[]) {
    const e = this.owned(profileId, id);
    if (e.draft.latestRevision !== expected) throw new DraftConflict();
    const ts = this.now().toISOString();
    const rev = buildRevision(e.draft, expected + 1, segments, ts);
    e.revs.push(rev);
    e.draft = {
      ...e.draft,
      latestRevision: rev.revision,
      updatedAt: ts,
      questions: e.draft.questions?.map((question) => ({ ...question, answerSegmentId: null })),
    };
    return rev;
  }

  async setQuestionAnswer(profileId: string, id: string, expected: number, questionId: string, answerSegmentId: string | null) {
    const e = this.owned(profileId, id);
    const revision = e.revs.at(-1);
    if (!revision || revision.revision !== expected) throw new DraftConflict();
    const questions = updateQuestionAnswer(e.draft.questions ?? [], revision.segments, questionId, answerSegmentId);
    e.draft = { ...e.draft, questions, updatedAt: this.now().toISOString() };
    return e.draft;
  }

  async discard(profileId: string, id: string) {
    this.owned(profileId, id);
    this.drafts.delete(id);
  }

  clear(): void {
    this.drafts.clear();
  }
}
