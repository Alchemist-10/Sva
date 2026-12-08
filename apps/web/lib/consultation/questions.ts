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
});
export type VisitQuestion = z.infer<typeof VisitQuestion>;

export const VisitQuestions = z.array(VisitQuestion).max(MAX_VISIT_QUESTIONS)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Duplicate question");

export function doctorParagraphs(segments: readonly TranscriptSegment[]): TranscriptSegment[] {
  return segments.filter(({ speaker, attributionSource }) => speaker === "doctor" && attributionSource === "user_labeled");
}

const FOLLOW_UP = /\b(?:come back|return|follow[ -]up|next (?:visit|appointment))\b/i;
const TIMING = /\b(?:tomorrow|next|days?|weeks?|months?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d/i;
const COMMON = new Set("about after before can could doctor does else from have need please should that their them then there these they this want were what when where which will with would your".split(" "));
const terms = (text: string) =>
  new Set((text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
    .filter((token) => token.length >= 4 && !COMMON.has(token)));

export function suggestAnswer(question: string, paragraphs: readonly TranscriptSegment[]): TranscriptSegment | null {
  const questionTerms = terms(question);
  const matches = doctorParagraphs(paragraphs).filter(({ text }) => {
    // Match a single declarative sentence so terms from unrelated remarks cannot combine.
    const sentences = text.match(/[^.!?।]+(?:[.!?।]+|$)/gu) ?? [];
    return sentences.some((sentence) => {
      if (sentence.includes("?")) return false;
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
  answerSegmentId: string | null,
): VisitQuestion[] {
  if (!questions.some((question) => question.id === questionId)) throw new Error("Question not found.");
  if (answerSegmentId !== null && !doctorParagraphs(segments).some(({ id }) => id === answerSegmentId)) {
    throw new Error("Choose a paragraph labeled Doctor.");
  }
  return questions.map((question) => question.id === questionId ? { ...question, answerSegmentId } : question);
}
