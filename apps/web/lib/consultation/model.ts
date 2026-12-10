import { TranscriptRevision, type TranscriptSegment } from "@sva/contracts";
import { z } from "zod";
import { StampFields } from "@/lib/db/idb";
import type { LocaleCode } from "@/lib/db/profiles";
import { type PreparedQuestion, type QuestionAnswer, VisitQuestions } from "./questions";

export const MAX_SEGMENTS = 50;
export const MAX_SEGMENT_CHARS = 5000;
export const RETENTION_POLICY_VERSION = "draft-retention-1";

export type DraftSource = "manual" | "fixture" | "local" | "cloud";

export const ConsultationDraft = z.strictObject({
  ...StampFields,
  id: z.uuid(),
  profileId: z.uuid(),
  source: z.enum(["manual", "fixture", "local", "cloud"]),
  fixtureId: z.string().nullable(),
  locale: z.enum(["en-IN", "ml-IN", "hi-IN"]),
  retained: z.boolean(),
  consentId: z.uuid().nullable(),
  status: z.literal("draft"),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  latestRevision: z.number().int().min(1),
  questions: VisitQuestions.optional(),
});
export type ConsultationDraft = z.infer<typeof ConsultationDraft>;

// Stored revision = contract TranscriptRevision plus when it was saved. Never updated after insert.
export const StoredRevision = TranscriptRevision.and(z.strictObject({ ...StampFields, savedAt: z.iso.datetime() }));
export type StoredRevision = z.infer<typeof StoredRevision>;

export const RetentionConsent = z.strictObject({
  ...StampFields,
  id: z.uuid(),
  profileId: z.uuid(),
  consultationId: z.uuid(),
  scope: z.literal("retain"),
  grantedAt: z.iso.datetime(),
  revokedAt: z.iso.datetime().nullable(),
  policyVersion: z.literal(RETENTION_POLICY_VERSION),
});
export type RetentionConsent = z.infer<typeof RetentionConsent>;

export type NewDraft = {
  profileId: string;
  source: DraftSource;
  fixtureId: string | null;
  locale: LocaleCode;
  segments: TranscriptSegment[];
  questions?: PreparedQuestion[];
};

export class DraftConflict extends Error {
  constructor() {
    super("This transcript changed since you opened it. Reload it and try again.");
    this.name = "DraftConflict";
  }
}

export class DraftNotFound extends Error {
  constructor() {
    super("Transcript not found for this profile.");
    this.name = "DraftNotFound";
  }
}

// Same interface for retained (IndexedDB) and session-only (memory) drafts.
export interface DraftStore {
  readonly retained: boolean;
  create(input: NewDraft): Promise<{ draft: ConsultationDraft; revision: StoredRevision }>;
  list(profileId: string): Promise<ConsultationDraft[]>;
  revisions(profileId: string, id: string): Promise<StoredRevision[]>;
  addRevision(profileId: string, id: string, expected: number, segments: TranscriptSegment[]): Promise<StoredRevision>;
  setQuestionAnswer(profileId: string, id: string, expected: number, questionId: string, answer: QuestionAnswer): Promise<ConsultationDraft>;
  discard(profileId: string, id: string): Promise<void>;
}

export function buildDraft(input: NewDraft, retained: boolean, consentId: string | null, now: string): ConsultationDraft {
  return ConsultationDraft.parse({
    id: crypto.randomUUID(),
    profileId: input.profileId,
    source: input.source,
    fixtureId: input.fixtureId,
    locale: input.locale,
    retained,
    consentId,
    status: "draft",
    createdAt: now,
    updatedAt: now,
    latestRevision: 1,
    questions: input.questions?.map(({ id, text, locale }) => ({ id, text, locale, answerSegmentId: null })),
  });
}

export function buildRevision(d: ConsultationDraft, revision: number, segments: TranscriptSegment[], now: string): StoredRevision {
  if (segments.length > MAX_SEGMENTS) throw new Error("Too many segments");
  return StoredRevision.parse({
    consultationId: d.id,
    profileId: d.profileId,
    revision,
    source: d.source,
    locale: d.locale,
    segments,
    savedAt: now,
  });
}
