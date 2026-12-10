import { cpLen, QuestionMatchesRequest, QuestionMatchesResponse, type Evidence, type TranscriptRevision, type TranscriptSegment } from "@sva/contracts";
import { apiUrl } from "@/lib/platform/api";
import { localDateIn } from "@/lib/plan/dates";
import { checkFollowUps, checkResponse, requestExtract, type ExtractOptions } from "./extract";
import { answerExcerpts, answerParagraphs } from "./questions";

const TOPICS = [
  { label: "Medicines", question: "What medicine did the doctor tell the patient to take?", limit: 3 },
  { label: "Follow-up", question: "When should the patient come back for the next visit?", limit: 1 },
  { label: "Next steps", question: "Which report or documents should the patient bring for the next visit?", limit: 2 },
  { label: "Test to arrange", question: "What test did the clinician ask the patient to get?", limit: 3 },
  { label: "Medicine course", question: "What did the clinician ask the patient to finish taking, or for how long?", limit: 3 },
] as const;

const DOCUMENT = /\b(?:reports?|prescriptions?|records?|scans?|documents?)\b|रिपोर्ट|रिपोर्टें|റിപ്പോർട്ട്|രേഖ/iu;
const DOCUMENT_ACTION = /\b(?:bring|carry|take|already have|on file|laana|laiye|lekar|zaroorat nahi|kond(?:u)?vara)\b|लाइए|लाना|हमारे\s+पास|पहले\s+से|കൊണ്ടു\s*വര|കയ്യിലുണ്ട്/iu;
const IS_QUESTION = /[?？]|^\s*(?:(?:should|can|do|does|did|will|would|could)\s+(?:i|we|you|they)\b|क्या\s)/iu;
const TEST = /\b(?:blood tests?|urine tests?|lab tests?|blood work|blood counts?|cbc|hba1c|x[ -]?rays?|ultrasounds?|scans?)\b|खून\s+की\s+जाँच|ब्लड\s+टेस्ट|രക്തപരിശോധന|ബ്ലഡ്\s*ടെസ്റ്റ്/iu;
const TEST_ACTION = /^\s*(?:please\s+)?(?:(?:you\s+(?:should|must|need to)\s+)?(?:get|do|have|schedule|book|arrange)\s|you\s+need\s+(?:a|an)\s)|\b(?:karwa\s+li(?:ji|jiye|jiyeh)|karva\s+lijiye|karwaiye|cheythu\s+varuka)\b|करवा\s*(?:लीजिए|लें)|कराइए|ചെയ്യുക|ചെയ്തു\s*വരിക|നടത്തുക/iu;
const COURSE_ACTION = /^\s*(?:please\s+)?(?:you\s+(?:should|must|need to)\s+)?(?:finish|complete)\s.*\b(?:course|tablets?|capsules?|medicine|antibiotics?)\b|\bcourse\s+poora\s+(?:kijiye|kariye|karna)\b|कोर्स\s+पूरा\s+कर|കോഴ്സ്\s+പൂർത്തിയാക്ക/iu;
const MEDICINE_DURATION = /^\s*(?:please\s+)?(?:you\s+(?:should|must|need to)\s+)?(?:take|continue)\s.+\b(?:for\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|thirty)\s+(?:days?|weeks?)|until\s+the\s+course\s+is\s+(?:complete|finished))\b/iu;
const MEDICINE = /\b(?:tablets?|capsules?|medicines?|medications?|antibiotics?|prescription|mg|milligrams?)\b/iu;
const UNCERTAIN_TASK = /\b(?:no|not|never|stop|skip|unless|if|maybe|might|could|optional|instead|sorry|nahi|nahin|mat|agar)\b|(?:don['’]t|isn['’]t|doesn['’]t|नहीं|मत\s|अगर|വേണ്ട|എങ്കിൽ)/iu;

type Quote = Pick<TranscriptSegment, "speaker" | "attributionSource"> & { segmentId: string; text: string };
export type VisitSummaryGroup = { label: (typeof TOPICS)[number]["label"]; quotes: Quote[] };
export function isVisitTaskGroup(label: VisitSummaryGroup["label"]) {
  return label === "Test to arrange" || label === "Medicine course";
}

function taskQuotes(paragraphs: TranscriptSegment[], matches: (text: string) => boolean): Quote[] {
  return paragraphs.flatMap((segment) => answerExcerpts(segment.text)
    .filter((text) => text.length <= 300 && !IS_QUESTION.test(text) && !UNCERTAIN_TASK.test(text) && matches(text))
    .map((text) => quote(segment, text)));
}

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
    taskQuotes(paragraphs, (text) => TEST.test(text) && TEST_ACTION.test(text)),
    taskQuotes(paragraphs, (text) => COURSE_ACTION.test(text) || (
      MEDICINE_DURATION.test(text) && !TEST.test(text) && (
        MEDICINE.test(text) || medicines.some(({ evidence }) => evidence.name && text.includes(evidence.name.quote))
      )
    )),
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
      const response = await fetch(apiUrl("/api/question-matches"), {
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
