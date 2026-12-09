import { cpLen, QuestionMatchesRequest, QuestionMatchesResponse, type Evidence, type TranscriptRevision, type TranscriptSegment } from "@sva/contracts";
import { localDateIn } from "@/lib/plan/dates";
import { checkFollowUps, checkResponse, requestExtract, type ExtractOptions } from "./extract";
import { answerExcerpts, answerParagraphs } from "./questions";

const TOPICS = [
  { label: "Medicines", question: "What medicine did the doctor tell the patient to take?", limit: 3 },
  { label: "Follow-up", question: "When should the patient come back for the next visit?", limit: 1 },
  { label: "Next steps", question: "Which report or documents should the patient bring for the next visit?", limit: 2 },
] as const;

const DOCUMENT = /\b(?:reports?|prescriptions?|records?|scans?|documents?)\b|रिपोर्ट|रिपोर्टें|റിപ്പോർട്ട്|രേഖ/iu;
const DOCUMENT_ACTION = /\b(?:bring|carry|take|already have|on file|laana|laiye|lekar|zaroorat nahi|kond(?:u)?vara)\b|लाइए|लाना|हमारे\s+पास|पहले\s+से|കൊണ്ടു\s*വര|കയ്യിലുണ്ട്/iu;
const IS_QUESTION = /[?？]|^\s*(?:(?:should|can|do|does|did|will|would|could)\s+(?:i|we|you|they)\b|क्या\s)/iu;

type Quote = Pick<TranscriptSegment, "speaker" | "attributionSource"> & { segmentId: string; text: string };
export type VisitSummaryGroup = { label: (typeof TOPICS)[number]["label"]; quotes: Quote[] };

function excerptFor(segment: TranscriptSegment, evidence: Evidence): string {
  // Use the validated code-point offsets to distinguish repeated wording.
  let cursor = 0;
  for (const excerpt of answerExcerpts(segment.text)) {
    const at = segment.text.indexOf(excerpt, cursor);
    if (at < 0) break;
    cursor = at + excerpt.length;
    const start = cpLen(segment.text.slice(0, at));
    if (start <= evidence.startChar && evidence.endChar <= start + cpLen(excerpt)) return excerpt;
  }
  return evidence.quote;
}

function quote(segment: TranscriptSegment, text: string): Quote {
  return { segmentId: segment.id, speaker: segment.speaker, attributionSource: segment.attributionSource, text };
}

export function summaryCandidates(transcript: TranscriptRevision, extracted: unknown, date: string): Quote[][] {
  const paragraphs = answerParagraphs(transcript.segments);
  const byId = new Map(paragraphs.map((segment) => [segment.id, segment]));
  const evidenceQuotes = (items: (Evidence | undefined)[]) => items.flatMap((item) => {
    const segment = item && byId.get(item.segmentId);
    return item && segment ? [quote(segment, excerptFor(segment, item))] : [];
  });
  const medicines = checkResponse(transcript, extracted).suggestions;
  const followUps = checkFollowUps(transcript, extracted, date).suggestions;
  return [
    evidenceQuotes(medicines.flatMap(({ evidence }) => [evidence.name ?? evidence.strength, evidence.dose ?? evidence.frequency])),
    evidenceQuotes(followUps.map(({ evidence }) => evidence.date)),
    paragraphs.flatMap((segment) => answerExcerpts(segment.text)
      .filter((text) => DOCUMENT.test(text) && DOCUMENT_ACTION.test(text) && !IS_QUESTION.test(text))
      .map((text) => quote(segment, text))),
  ].map((group) => [...new Map(group.map((item) => [item.text, item])).values()].slice(0, 10));
}

export async function summarizeVisit(transcript: TranscriptRevision, opts: ExtractOptions): Promise<VisitSummaryGroup[]> {
  const extracted = await requestExtract(transcript, opts);
  const candidates = summaryCandidates(transcript, extracted, localDateIn(opts.consultationAt, opts.timezone));
  const passages: string[] = [];
  const prepared = TOPICS.flatMap((topic, i) => {
    const quotes = candidates[i];
    const indexes = quotes.flatMap(({ text }) => {
      if (cpLen(text) > 1000) return [];
      const index = passages.push(text) - 1;
      return [index];
    });
    return quotes.length ? [{ topic, quotes, indexes }] : [];
  });
  const queries = prepared.filter(({ indexes }) => indexes.length > 0);
  const request = QuestionMatchesRequest.safeParse({
    passages,
    questions: queries.map(({ topic, indexes }) => ({ text: topic.question, candidates: indexes })),
  });
  if (request.success) {
    try {
      const response = await fetch("/api/question-matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request.data),
        signal: AbortSignal.any([opts.signal, AbortSignal.timeout(4500)]),
      });
      if (response.ok) {
        const ranking = QuestionMatchesResponse.safeParse(await response.json());
        if (ranking.success && ranking.data.matches.length === queries.length) {
          ranking.data.matches.forEach((index, row) => {
            const group = queries[row];
            if (index === null || !group.indexes.includes(index)) return;
            const preferred = passages[index];
            group.quotes.sort((a, b) => Number(b.text === preferred) - Number(a.text === preferred));
          });
        }
      }
    } catch {
      // The evidence-backed quotes can still be shown if E5 is unavailable.
    }
  }
  return prepared.map(({ topic, quotes }) => ({ label: topic.label, quotes: quotes.slice(0, topic.limit) }));
}
