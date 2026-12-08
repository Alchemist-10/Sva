import type { TranscriptSegment } from "@sva/contracts";
import { z } from "zod";

export const MAX_VISIT_QUESTIONS = 10;
export const MAX_QUESTION_CHARS = 240;
export const PreparedQuestion = z.strictObject({
  id: z.uuid(),
  text: z.string().trim().min(1).max(MAX_QUESTION_CHARS),
  locale: z.enum(["en-IN", "ml-IN", "hi-IN"]),
});
export type PreparedQuestion = z.infer<typeof PreparedQuestion>;
export type PreparedQuestionChange = { kind: "add"; question: PreparedQuestion } | { kind: "remove"; id: string };

export const PreparedQuestions = z.array(PreparedQuestion).max(MAX_VISIT_QUESTIONS)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Duplicate question");

export const VisitQuestion = PreparedQuestion.extend({
  answerSegmentId: z.uuid().nullable(),
  answerSpeakerConfirmed: z.literal(true).optional(),
});
export type VisitQuestion = z.infer<typeof VisitQuestion>;
export type QuestionAnswer = { segmentId: string; confirmDoctor: boolean } | null;

export const VisitQuestions = z.array(VisitQuestion).max(MAX_VISIT_QUESTIONS)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Duplicate question");

export function answerParagraphs(segments: readonly TranscriptSegment[]): TranscriptSegment[] {
  return segments.filter(({ speaker, attributionSource }) =>
    speaker === "unknown" || (speaker === "doctor" && attributionSource === "user_labeled"),
  );
}

const FOLLOW_UP = /\b(?:come back|return|follow[ -]up|next (?:visit|appointment))\b/i;
const TIMING = /\b(?:tomorrow|next|days?|weeks?|months?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d/i;
// Speech recognition sometimes omits the question mark from a patient's question.
const QUESTION_START = /^\s*(?:(?:who|what|where|when|why|how|which)\s+(?:am|are|can|could|did|do|does|is|should|will|would)|(?:can|could|do|does|did|should|would|will|may)\s+(?:i|we|you|he|she|they))\b/i;
const COMMON = new Set("about after before can could doctor does else from have need please should that their them then there these they this want were what when where which will with would your".split(" "));
const terms = (text: string) =>
  new Set((text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
    .filter((token) => token.length >= 4 && !COMMON.has(token)));

export function suggestAnswer(question: string, paragraphs: readonly TranscriptSegment[]): TranscriptSegment | null {
  const questionTerms = terms(question);
  const matches = answerParagraphs(paragraphs).filter(({ text }) => {
    // Match a single declarative sentence so terms from unrelated remarks cannot combine.
    const sentences = text.match(/[^.!?।]+(?:[.!?।]+|$)/gu) ?? [];
    return sentences.some((sentence) => {
      if (sentence.includes("?") || QUESTION_START.test(sentence)) return false;
      if (FOLLOW_UP.test(question) && FOLLOW_UP.test(sentence) && TIMING.test(sentence)) return true;
      const sentenceTerms = terms(sentence);
      return [...questionTerms].filter((token) => sentenceTerms.has(token)).length >= 2;
    });
  });
  return matches.length === 1 ? matches[0] : null;
}

export function updateQuestionAnswer(
  questions: readonly VisitQuestion[],
  segments: readonly TranscriptSegment[],
  questionId: string,
  answer: QuestionAnswer,
): VisitQuestion[] {
  if (!questions.some((question) => question.id === questionId)) throw new Error("Question not found.");
  const source = answer && answerParagraphs(segments).find(({ id }) => id === answer.segmentId);
  if (answer && (!source || (source.speaker === "unknown" && answer.confirmDoctor !== true))) {
    throw new Error("Confirm that the doctor said the selected passage.");
  }
  return questions.map((question) => question.id === questionId ? {
    ...question,
    answerSegmentId: answer?.segmentId ?? null,
    answerSpeakerConfirmed: source && source.speaker === "unknown" ? true : undefined,
  } : question);
}

export function clearQuestionAnswers(questions: VisitQuestion[] | undefined): VisitQuestion[] | undefined {
  return questions?.map((question) => ({ ...question, answerSegmentId: null, answerSpeakerConfirmed: undefined }));
}
