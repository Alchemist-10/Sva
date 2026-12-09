import { cpLen, type QuestionMatchesRequest, type TranscriptSegment } from "@sva/contracts";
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
  answerExcerpt: z.string().min(1).optional(),
});
export type VisitQuestion = z.infer<typeof VisitQuestion>;
export type AnswerPassage = { segmentId: string; text: string };
export type QuestionAnswer = { segmentId: string; confirmDoctor: boolean; excerpt?: string } | null;

export const VisitQuestions = z.array(VisitQuestion).max(MAX_VISIT_QUESTIONS)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Duplicate question");

export function answerParagraphs(segments: readonly TranscriptSegment[]): TranscriptSegment[] {
  return segments.filter(({ speaker, attributionSource }) =>
    speaker === "unknown" || (speaker === "doctor" && attributionSource === "user_labeled"),
  );
}

const FOLLOW_UP_QUESTION = /\b(?:come back|return|follow[ -]?up|next (?:visit|appointment)|see (?:you|the doctor) again)\b/i;
const FOLLOW_UP_ACTION = /\b(?:come(?: back)?|return|follow[ -]?up|see (?:you|me)|(?:next )?(?:visit|appointment))\b/i;
const FOLLOW_UP_TIME = /\b(?:today|tomorrow|next (?:week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|an)\s+(?:days?|weeks?|months?)|\d{1,2}[/-]\d{1,2})\b/i;
const DOCUMENT = /\b(?:reports?|results?|prescriptions?|records?|scans?)\b/gi;
const BRING_ACTION = /\b(?:bring|take|carry|need|leave)\b/i;
const ON_FILE = /\b(?:already (?:have|got)|on file|already (?:here|with us))\b/i;
// Speech recognition sometimes omits the question mark from a patient's question.
const QUESTION_START = /^\s*(?:(?:who|what|where|when|why|how|which)\s+(?:am|are|can|could|did|do|does|is|should|will|would)|(?:can|could|do|does|did|should|would|will|may)\s+(?:i|we|you|he|she|they))\b/i;
const COMMON = new Set("about after before can could doctor does else from have need please should that their them then there these they this want were what when where which will with would your".split(" "));
const terms = (text: string) =>
  new Set((text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
    .filter((token) => token.length >= 4 && !COMMON.has(token)));

export function answerExcerpts(text: string): string[] {
  // Keep punctuation and negation exactly as written, including decimals such as 2.5.
  return text.split(/(?<=[.!?।;])\s+|\n+|(?<=,)\s+(?=(?:you|we|please|come|return|bring|take|carry|do not|don['’]?t)\b)/iu)
    .map((part) => part.trim()).filter(Boolean);
}

const documentTerms = (text: string) =>
  (text.toLowerCase().match(DOCUMENT) ?? []).map((word) => word.replace(/s$/, ""));

type AnswerTopic = { kind: "document"; documents: string[] } | { kind: "timing" | "general" };

function answerTopic(question: string): AnswerTopic {
  const documents = documentTerms(question);
  // "Next visit" can be context for a question about bringing a document.
  if (documents.length && BRING_ACTION.test(question)) return { kind: "document", documents };
  return { kind: FOLLOW_UP_QUESTION.test(question) ? "timing" : "general" };
}

export function matchingAnswers(question: string, paragraphs: readonly TranscriptSegment[]): AnswerPassage[] {
  const questionTerms = terms(question);
  const topic = answerTopic(question);
  const matches = new Map<string, AnswerPassage>();
  for (const segment of answerParagraphs(paragraphs)) {
    for (const text of answerExcerpts(segment.text)) {
      if (text.includes("?") || QUESTION_START.test(text)) continue;
      const passageTerms = terms(text);
      const supported = topic.kind === "document"
        ? documentTerms(text).some((word) => topic.documents.includes(word)) && (BRING_ACTION.test(text) || ON_FILE.test(text))
        : topic.kind === "timing"
          ? FOLLOW_UP_ACTION.test(text) && FOLLOW_UP_TIME.test(text)
          : [...questionTerms].filter((token) => passageTerms.has(token)).length >= 2;
      if (supported && !matches.has(text)) matches.set(text, { segmentId: segment.id, text });
    }
  }
  return [...matches.values()];
}

// Timing questions need a visit cue and a time phrase in the same quote.
const LOCAL_VISIT = /(?:आइ[एय]े?|आईए|आए[ंँ]?|आना|दिखाइए|मिलिए|के\s+लिए\s+[^.!?।]*?बाद\s+(?:आई|आइ)\s*[.!।]?\s*$|വര(?:ണം|ൂ|ാൻ)|കാണിക്കണം|\b(?:aaiye|aaye|aana|dikhaiye|varanam|veendum)\b)/iu;
const LOCAL_TIME = /(?:ह[फ़फ]+्?त[ेा]|सप्ताह|महीन[ेा]|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|रविवार|ആഴ്ച|ദിവസം|മാസം|\b(?:hafte|hafta|mahine|mahina|aazhcha|azcha|fortnight)\b)/iu;
const TRANSCRIPT_QUESTION = /^\s*(?:(?:क्या|कब|कहाँ|എപ്പോൾ|എവിടെ)\s|(?:kya|kab|eppol)\b)/iu;
const LOCAL_REPORT = /രേഖ|റിപ്പോർട്ട്|रिपोर्ट|\b(?:ripot|riport)\b/iu;
const LOCAL_DOCUMENT_ACTION = /(?:लाइए|लाना|ले\s+आ|हमारे\s+पास|पहले\s+से|കൊണ്ടു\s*വര|കയ്യിലുണ്ട്|\b(?:laiye|laana|lekar|hamare paas|kond(?:u)?vara)\b)/iu;

type MatchRequest = z.infer<typeof QuestionMatchesRequest>;
export type SemanticQuestionBatch = {
  request: MatchRequest;
  questionIds: string[];
  passages: AnswerPassage[];
};

export function semanticQuestionBatch(
  questions: readonly VisitQuestion[], paragraphs: readonly TranscriptSegment[],
): SemanticQuestionBatch | null {
  const excerpts = answerParagraphs(paragraphs).flatMap((segment) =>
    answerExcerpts(segment.text)
      .filter((text) => cpLen(text) <= 1000 && !text.includes("?")
        && !QUESTION_START.test(text) && !TRANSCRIPT_QUESTION.test(text))
      .map((text) => ({ segmentId: segment.id, text })));
  const unique = [...new Map(excerpts.map((passage) => [passage.text, passage])).values()];
  const passages: AnswerPassage[] = [];
  let characters = 0;
  for (const passage of unique) {
    characters += cpLen(passage.text);
    if (passages.length === 100 || characters > 40_000) break;
    passages.push(passage);
  }

  const request: MatchRequest = { questions: [], passages: passages.map(({ text }) => text) };
  const questionIds: string[] = [];
  for (const question of questions) {
    if (question.answerSegmentId || matchingAnswers(question.text, paragraphs).length) continue;
    const topic = answerTopic(question.text);
    const candidates = passages.flatMap(({ text }, index) => {
      if (topic.kind === "timing") {
        return (FOLLOW_UP_ACTION.test(text) || LOCAL_VISIT.test(text)) && (FOLLOW_UP_TIME.test(text) || LOCAL_TIME.test(text))
          ? [index] : [];
      }
      if (topic.kind === "document") {
        const hasDocument = documentTerms(text).some((word) => topic.documents.includes(word))
          || (topic.documents.includes("report") && LOCAL_REPORT.test(text));
        return hasDocument && (BRING_ACTION.test(text) || ON_FILE.test(text) || LOCAL_DOCUMENT_ACTION.test(text))
          ? [index] : [];
      }
      return [index];
    });
    if (!candidates.length) continue;
    questionIds.push(question.id);
    request.questions.push({ text: question.text, candidates });
  }
  return questionIds.length ? { request, questionIds, passages } : null;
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
  if (answer?.excerpt && (!source || !answerExcerpts(source.text).includes(answer.excerpt))) {
    throw new Error("The quoted answer does not match the current transcript.");
  }
  return questions.map((question) => question.id === questionId ? {
    ...question,
    answerSegmentId: answer?.segmentId ?? null,
    answerSpeakerConfirmed: source && source.speaker === "unknown" ? true : undefined,
    answerExcerpt: answer?.excerpt,
  } : question);
}

export function clearQuestionAnswers(questions: VisitQuestion[] | undefined): VisitQuestion[] | undefined {
  return questions?.map((question) => ({ ...question, answerSegmentId: null, answerSpeakerConfirmed: undefined, answerExcerpt: undefined }));
}
