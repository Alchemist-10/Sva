import { CandidateRecord, ConsultationReview, type TranscriptRevision } from "@sva/contracts";
import { ConsultationDraft, StoredRevision } from "@/lib/consultation/model";
import { PATIENT_LABEL_NEEDED } from "@/lib/plan/note";
import { isActive, Profile } from "./profiles";
import { request, transact } from "./idb";

export class NoteRejected extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = "NoteRejected";
  }
}

export type NoteRecord = CandidateRecord & { proposal: { kind: "note" } };

type KeepInput = {
  activeProfileId: string;
  record: CandidateRecord;
  // Session-only drafts pass their in-memory transcript; retained drafts are read from storage.
  transcript: TranscriptRevision | null;
};

const isNote = (r: CandidateRecord): r is NoteRecord => r.proposal.kind === "note";

// Notes are kept in the `candidates` store as needs_review records. They never
// touch medicationPlans, followUps, measurementTasks or doseReports.
export class NoteRepository {
  constructor(private readonly db: IDBDatabase) {}

  async list(profileId: string, consultationId?: string): Promise<NoteRecord[]> {
    const rows = await transact(this.db, ["candidates"], "readonly", (t) =>
      request(t.objectStore("candidates").index("profileId").getAll(profileId) as IDBRequest<unknown[]>),
    );
    return rows.flatMap((row) => {
      const p = CandidateRecord.safeParse(row);
      if (!p.success || !isNote(p.data) || p.data.profileId !== profileId) return [];
      return consultationId === undefined || p.data.consultationId === consultationId ? [p.data] : [];
    });
  }

  // Validates and writes one note in ONE transaction. Keeping the same note again
  // returns the stored row and writes nothing.
  async keep({ activeProfileId, record, transcript }: KeepInput): Promise<{ note: NoteRecord; created: boolean }> {
    const stores = ["profiles", "meta", "consultations", "transcriptRevisions", "candidates"] as const;
    return transact(this.db, [...stores], "readwrite", async (t) => {
      const rec = CandidateRecord.safeParse(record);
      if (!rec.success) throw new NoteRejected(rec.error.issues[0]?.message ?? "invalid note");
      const r = rec.data;
      if (!isNote(r) || r.state !== "needs_review" || r.verification !== null) throw new NoteRejected("only a note kept for review can be saved here");
      if (r.profileId !== activeProfileId) throw new NoteRejected("note belongs to another profile");
      const profile = Profile.safeParse(await request(t.objectStore("profiles").get(r.profileId)));
      if (!profile.success) throw new NoteRejected("profile does not exist");
      if (!(await isActive(t, r.profileId))) throw new NoteRejected("profile is not the active profile");

      const existing = CandidateRecord.safeParse(await request(t.objectStore("candidates").get(r.proposal.id)));
      if (existing.success) {
        if (existing.data.profileId !== r.profileId || !isNote(existing.data)) throw new NoteRejected("note belongs to another profile");
        return { note: existing.data, created: false };
      }

      const ev = r.proposal.evidence;
      let source: TranscriptRevision | null = transcript;
      const draft = ConsultationDraft.safeParse(await request(t.objectStore("consultations").get(r.consultationId)));
      if (draft.success) {
        if (draft.data.profileId !== r.profileId) throw new NoteRejected("consultation belongs to another profile");
        if (draft.data.latestRevision !== ev.revision) throw new NoteRejected("evidence is not from the current transcript revision");
        const row = StoredRevision.safeParse(await request(t.objectStore("transcriptRevisions").get([r.consultationId, ev.revision])));
        if (!row.success) throw new NoteRejected("transcript revision not found");
        const { consultationId, profileId, revision, source: src, locale, segments } = row.data;
        source = { consultationId, profileId, revision, source: src, locale, segments };
      }
      if (!source) throw new NoteRejected("transcript not available");
      const review = ConsultationReview.safeParse({ consultationId: r.consultationId, profileId: r.profileId, transcript: source, candidates: [r] });
      if (!review.success) throw new NoteRejected(review.error.issues[0]?.message ?? "evidence check failed");
      const speaker = source.segments.find((s) => s.id === ev.segmentId)?.speaker;
      if (r.attribution !== speaker) throw new NoteRejected("note speaker does not match the transcript");
      if (r.proposal.noteKind === "patient_statement" && speaker !== "patient") throw new NoteRejected(PATIENT_LABEL_NEEDED);
      if (r.proposal.text !== ev.quote) throw new NoteRejected("note text must be the exact quote");

      await request(t.objectStore("candidates").add(r));
      return { note: r, created: true };
    });
  }
}
