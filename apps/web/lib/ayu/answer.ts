// Turns a typed intent into Ayu's answer from the active profile's verified
// records (#19). Pure and read-only: `loadRecords` only calls list/read
// methods, and `answer` never touches storage. Captions are always shown; the
// spoken text is the same words, shortened only to fit the speech limit.
import type { IntentResult } from "@sva/contracts";
import { cpLen } from "@sva/contracts";
import type { ConsultationDraft, StoredRevision } from "@/lib/consultation/model";
import type { ConsultationRepository } from "@/lib/db/consultations";
import type { DoseRepository } from "@/lib/db/doses";
import type { FollowUp, MeasurementTask, MedicationPlan, PlanRepository } from "@/lib/db/plans";
import { localDateIn } from "@/lib/plan/dates";
import { fmtQty } from "@/lib/plan/format";
import { type ReadbackLocale, TEMPLATES } from "@/lib/plan/readback";
import { type DoseReport, type DoseSnooze, type DoseState, localTimeIn, type Occurrence, todaysOccurrences } from "@/lib/plan/occurrences";

export const MAX_SPOKEN_CHARS = 500;

// Long dates follow the profile language. The calendar day comes from the profile time zone, so only the wording changes.
const dateIn = (d: string, locale: ReadbackLocale) =>
  new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

// Ask Ayu's own error and notice lines, in the profile language.
export function askCopy(locale: ReadbackLocale) {
  const w = WORDS[locale];
  return { gone: w.askGone, failed: w.askFailed, tooLong: w.askTooLong, readFailed: w.askReadFailed };
}

export type Records = {
  profileId: string;
  plans: MedicationPlan[];
  reports: DoseReport[];
  prefs: Record<string, string>;
  snoozes: DoseSnooze[];
  followUps: FollowUp[];
  tasks: MeasurementTask[];
  // Retained consultation drafts with their latest revision (null if it could not be read).
  drafts: { draft: ConsultationDraft; latest: StoredRevision | null }[];
};

export type DoseLine = { id: string; medicine: string; when: string; state: string };

// One consultation the profile has a record of: a retained draft, or one known
// only from instructions applied from it (session-only transcript, not kept).
// `applied` means `date` is the day its instructions were applied, not a stated consultation date.
export type Consult = { id: string; label: string; date: string; time: string | null; at: string; kept: boolean; applied: boolean };

export type VerifiedItem = { id: string; title: string; detail: string; quotes: string[] };

export type Answer =
  | { kind: "today"; caption: string; spoken: string; lines: DoseLine[] }
  | { kind: "follow_up"; caption: string; spoken: string; quotes: string[] }
  | {
      kind: "consultation";
      caption: string;
      spoken: string;
      consultationId: string;
      verified: VerifiedItem[];
      // Doctor-labeled lines of the latest revision, exactly as stored; null when the transcript was not kept.
      heard: string[] | null;
      more: number;
    }
  | { kind: "choose"; caption: string; spoken: string; options: Consult[] }
  | { kind: "refusal"; caption: string; spoken: string }
  | { kind: "clarify"; caption: string; spoken: string }
  | { kind: "urgent" };

export const SUPPORTED = ["What is due today?", "When is my next follow-up?", "What did the doctor say?"] as const;

type Words = {
  doseChange: string;
  clinical: string;
  outOfScope: string;
  rephrase: (q: readonly string[]) => string;
  notKept: string;
  notConfirmed: string;
  todayNone: (name: string) => string;
  todayOne: (name: string) => string;
  todayMany: (n: number, name: string) => string;
  todayHint: string;
  state: Record<DoseState, string>;
  snoozedUntil: (t: string) => string;
  at: (t: string) => string;
  reminder: (t: string) => string;
  followNone: (name: string) => string;
  next: (name: string, date: string) => string;
  time: (t: string) => string;
  noTime: string;
  place: (p: string) => string;
  noPlace: string;
  doctorWords: (quotes: string) => string;
  noQuote: string;
  fromOn: (date: string) => string;
  gone: string;
  appliedSrc: (date: string) => string;
  cNone: (name: string) => string;
  cApplied: (date: string, name: string) => string;
  cOn: (label: string, name: string) => string;
  unreadable: string;
  verifiedN: (n: number) => string;
  noVerified: string;
  heard: (n: number) => string;
  noDoctor: string;
  heardHead: string;
  quoted: string;
  details: string;
  medicine: string;
  followUp: string;
  measurement: string;
  noUnit: string;
  confirmedBooking: string;
  chooseLead: (name: string, n: number) => string;
  retry: string;
  which: string;
  mostRecent: string;
  tap: string;
  storedLabel: (date: string) => string;
  appliedLabel: (date: string) => string;
  askGone: string;
  askFailed: string;
  askTooLong: (max: number) => string;
  askReadFailed: string;
};

// Ayu's own words. The ml and hi entries are unreviewed drafts: a fluent speaker must review them before release.
// Medicine names, quotes and transcript text are never translated; dates stay in the English format.
const WORDS: Record<ReadbackLocale, Words> = {
  "en-IN": {
    doseChange:
      "I can read your verified care plan, but I can't change a dose or stop a medicine. A change needs your doctor and a verified prescription. Please contact your doctor or pharmacist. Nothing was changed.",
    clinical: "I can't give medical advice. Please ask your doctor or pharmacist. Nothing was changed.",
    outOfScope: "I can't do that by voice yet, and nothing was changed. To report or snooze a dose, use the buttons in Today's doses.",
    rephrase: (q) => `Sorry, I didn't understand that. Nothing was changed. You can ask: "${q[0]}", "${q[1]}" or "${q[2]}"`,
    notKept: "The transcript was not kept. Only the verified instructions and their quoted words were saved.",
    notConfirmed: "This is a reminder. The booking is not confirmed.",
    todayNone: (n) => `No doses are scheduled today for ${n} in the verified care plan.`,
    todayOne: (n) => `One dose today for ${n}.`,
    todayMany: (c, n) => `${c} doses today for ${n}.`,
    todayHint: "The list is on the screen.",
    state: { upcoming: "upcoming", due: "due now", snoozed: "snoozed", not_reported: "not reported", taken: "reported taken", skipped: "reported skipped" },
    snoozedUntil: (t) => `snoozed until ${t}`,
    at: (t) => `at ${t}`,
    reminder: (t) => `reminder ${t}`,
    followNone: (n) => `No upcoming follow-up is recorded for ${n}.`,
    next: (n, d) => `Next follow-up for ${n}: ${d}.`,
    time: (t) => `Time ${t}.`,
    noTime: "No time was given.",
    place: (p) => `Place: ${p}.`,
    noPlace: "No place was given.",
    doctorWords: (q) => `The doctor's words: ${q}`,
    noQuote: "No quote was saved.",
    fromOn: (d) => `From the consultation on ${d}.`,
    gone: "From a consultation that is no longer on this device.",
    appliedSrc: (d) => `From a consultation whose transcript was not kept (instructions applied on ${d}).`,
    cNone: (n) => `No consultation is recorded for ${n}.`,
    cApplied: (d, n) => `A consultation with instructions applied on ${d}, for ${n}.`,
    cOn: (l, n) => `The consultation on ${l}, for ${n}.`,
    unreadable: "The transcript could not be read on this device.",
    verifiedN: (n) => `Verified instructions: ${n}.`,
    noVerified: "No verified instructions were saved from this consultation.",
    heard: (n) => `From the transcript, not verified: ${n} ${n === 1 ? "line" : "lines"} labeled as the doctor.`,
    noDoctor: "No transcript lines are labeled as the doctor.",
    heardHead: "From the transcript, not verified:",
    quoted: "Quoted:",
    details: "The details are on the screen.",
    medicine: "Medicine:",
    followUp: "Follow-up:",
    measurement: "Measurement:",
    noUnit: "No unit or target given.",
    confirmedBooking: "The record marks the booking as confirmed.",
    chooseLead: (n, c) => `${n} has ${c} consultations.`,
    retry: "That did not match one consultation.",
    which: "Which one?",
    mostRecent: "the most recent",
    tap: "Tap one, or say its number or date.",
    storedLabel: (d) => `${d} (transcript not kept)`,
    appliedLabel: (d) => `instructions applied on ${d} (transcript not kept)`,
    askGone: "That consultation is no longer on this device. Nothing was changed.",
    askFailed: "Ayu couldn't check that just now. Nothing was changed. Try again.",
    askTooLong: (n) => `Ask a shorter question (up to ${n} characters).`,
    askReadFailed: "Couldn't read your care plan on this device. Nothing was changed.",
  },
  "ml-IN": {
    doseChange:
      "നിങ്ങളുടെ സ്ഥിരീകരിച്ച മരുന്ന് പദ്ധതി എനിക്ക് വായിക്കാം, പക്ഷേ ഡോസ് മാറ്റാനോ മരുന്ന് നിർത്താനോ കഴിയില്ല. മാറ്റത്തിന് ഡോക്ടറും സാധുവായ കുറിപ്പടിയും വേണം. ദയവായി ഡോക്ടറെയോ ഫാർമസിസ്റ്റിനെയോ ബന്ധപ്പെടുക. ഒന്നും മാറ്റിയിട്ടില്ല.",
    clinical: "വൈദ്യോപദേശം നൽകാൻ എനിക്ക് കഴിയില്ല. ദയവായി ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ചോദിക്കുക. ഒന്നും മാറ്റിയിട്ടില്ല.",
    outOfScope: "ഇത് ശബ്ദത്തിലൂടെ ഇപ്പോൾ ചെയ്യാൻ കഴിയില്ല, ഒന്നും മാറ്റിയിട്ടില്ല. ഡോസ് രേഖപ്പെടുത്തുകയോ നീട്ടിവെക്കുകയോ ചെയ്യാൻ, ഇന്നത്തെ ഡോസുകളിലെ ബട്ടണുകൾ ഉപയോഗിക്കുക.",
    rephrase: (q) => `ക്ഷമിക്കണം, അത് മനസ്സിലായില്ല. ഒന്നും മാറ്റിയിട്ടില്ല. ഇങ്ങനെ ചോദിക്കാം: "${q[0]}", "${q[1]}" അല്ലെങ്കിൽ "${q[2]}"`,
    notKept: "ട്രാൻസ്ക്രിപ്റ്റ് സൂക്ഷിച്ചിട്ടില്ല. സ്ഥിരീകരിച്ച നിർദ്ദേശങ്ങളും അവയുടെ ഉദ്ധരിച്ച വാക്കുകളും മാത്രമേ സേവ് ചെയ്തിട്ടുള്ളൂ.",
    notConfirmed: "ഇതൊരു ഓർമ്മപ്പെടുത്തലാണ്. ബുക്കിംഗ് സ്ഥിരീകരിച്ചിട്ടില്ല.",
    todayNone: (n) => `ഇന്ന് ${n}ക്ക് സ്ഥിരീകരിച്ച മരുന്ന് പദ്ധതിയിൽ ഡോസുകളൊന്നും ഷെഡ്യൂൾ ചെയ്തിട്ടില്ല.`,
    todayOne: (n) => `ഇന്ന് ${n}ക്ക് ഒരു ഡോസ്.`,
    todayMany: (c, n) => `ഇന്ന് ${n}ക്ക് ${c} ഡോസുകൾ.`,
    todayHint: "പട്ടിക സ്ക്രീനിലുണ്ട്.",
    state: { upcoming: "വരാനിരിക്കുന്നു", due: "ഇപ്പോൾ സമയമായി", snoozed: "നീട്ടിവെച്ചു", not_reported: "റിപ്പോർട്ട് ചെയ്തിട്ടില്ല", taken: "കഴിച്ചതായി രേഖപ്പെടുത്തി", skipped: "ഒഴിവാക്കിയതായി രേഖപ്പെടുത്തി" },
    snoozedUntil: (t) => `${t} വരെ നീട്ടിവെച്ചു`,
    at: (t) => `${t}ന്`,
    reminder: (t) => `ഓർമ്മപ്പെടുത്തൽ ${t}`,
    followNone: (n) => `${n}ക്ക് വരാനിരിക്കുന്ന ഫോളോ-അപ്പൊന്നും രേഖപ്പെടുത്തിയിട്ടില്ല.`,
    next: (n, d) => `${n}ന്റെ അടുത്ത ഫോളോ-അപ്പ്: ${d}.`,
    time: (t) => `സമയം ${t}.`,
    noTime: "സമയം നൽകിയിട്ടില്ല.",
    place: (p) => `സ്ഥലം: ${p}.`,
    noPlace: "സ്ഥലം നൽകിയിട്ടില്ല.",
    doctorWords: (q) => `ഡോക്ടറുടെ വാക്കുകൾ: ${q}`,
    noQuote: "ഉദ്ധരിച്ച വാക്കുകൾ സേവ് ചെയ്തിട്ടില്ല.",
    fromOn: (d) => `${d}ലെ കൺസൾട്ടേഷനിൽ നിന്ന്.`,
    gone: "ഈ ഉപകരണത്തിൽ ഇനി ഇല്ലാത്ത ഒരു കൺസൾട്ടേഷനിൽ നിന്ന്.",
    appliedSrc: (d) => `ട്രാൻസ്ക്രിപ്റ്റ് സൂക്ഷിച്ചിട്ടില്ലാത്ത ഒരു കൺസൾട്ടേഷനിൽ നിന്ന് (${d}ന് നിർദ്ദേശങ്ങൾ പ്രയോഗിച്ചു).`,
    cNone: (n) => `${n}ക്ക് കൺസൾട്ടേഷനൊന്നും രേഖപ്പെടുത്തിയിട്ടില്ല.`,
    cApplied: (d, n) => `${d}ന് നിർദ്ദേശങ്ങൾ പ്രയോഗിച്ച ഒരു കൺസൾട്ടേഷൻ, ${n}ക്ക്.`,
    cOn: (l, n) => `${l}ലെ കൺസൾട്ടേഷൻ, ${n}ക്ക്.`,
    unreadable: "ഈ ഉപകരണത്തിൽ ട്രാൻസ്ക്രിപ്റ്റ് വായിക്കാനായില്ല.",
    verifiedN: (n) => `സ്ഥിരീകരിച്ച നിർദ്ദേശങ്ങൾ: ${n}.`,
    noVerified: "ഈ കൺസൾട്ടേഷനിൽ നിന്ന് സ്ഥിരീകരിച്ച നിർദ്ദേശങ്ങളൊന്നും സേവ് ചെയ്തിട്ടില്ല.",
    heard: (n) => `ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന്, സ്ഥിരീകരിച്ചിട്ടില്ല: ഡോക്ടറുടേതായി ലേബൽ ചെയ്ത ${n} വരികൾ.`,
    noDoctor: "ഡോക്ടറുടേതായി ലേബൽ ചെയ്ത ട്രാൻസ്ക്രിപ്റ്റ് വരികളൊന്നുമില്ല.",
    heardHead: "ട്രാൻസ്ക്രിപ്റ്റിൽ നിന്ന്, സ്ഥിരീകരിച്ചിട്ടില്ല:",
    quoted: "ഉദ്ധരണി:",
    details: "വിശദാംശങ്ങൾ സ്ക്രീനിലുണ്ട്.",
    medicine: "മരുന്ന്:",
    followUp: "ഫോളോ-അപ്പ്:",
    measurement: "അളവ്:",
    noUnit: "യൂണിറ്റോ ലക്ഷ്യമോ നൽകിയിട്ടില്ല.",
    confirmedBooking: "ബുക്കിംഗ് സ്ഥിരീകരിച്ചതായി രേഖ കാണിക്കുന്നു.",
    chooseLead: (n, c) => `${n}ക്ക് ${c} കൺസൾട്ടേഷനുകളുണ്ട്.`,
    retry: "ഇത് ഒരു കൺസൾട്ടേഷനുമായി പൊരുത്തപ്പെട്ടില്ല.",
    which: "ഏതാണ്?",
    mostRecent: "ഏറ്റവും പുതിയത്",
    tap: "ഒന്ന് തിരഞ്ഞെടുക്കുക, അല്ലെങ്കിൽ അതിന്റെ നമ്പറോ തീയതിയോ പറയുക.",
    storedLabel: (d) => `${d} (ട്രാൻസ്ക്രിപ്റ്റ് സൂക്ഷിച്ചിട്ടില്ല)`,
    appliedLabel: (d) => `${d}ന് നിർദ്ദേശങ്ങൾ പ്രയോഗിച്ചു (ട്രാൻസ്ക്രിപ്റ്റ് സൂക്ഷിച്ചിട്ടില്ല)`,
    askGone: "ഈ ഉപകരണത്തിൽ ഇനി ഇല്ലാത്ത ആ കൺസൾട്ടേഷൻ. ഒന്നും മാറ്റിയിട്ടില്ല.",
    askFailed: "ഇത് ഇപ്പോൾ പരിശോധിക്കാനായില്ല. ഒന്നും മാറ്റിയിട്ടില്ല. വീണ്ടും ശ്രമിക്കുക.",
    askTooLong: (n) => `കുറച്ചുകൂടി ചെറിയ ചോദ്യം ചോദിക്കുക (${n} അക്ഷരം വരെ).`,
    askReadFailed: "ഈ ഉപകരണത്തിൽ നിങ്ങളുടെ ചികിത്സാ പദ്ധതി വായിക്കാനായില്ല. ഒന്നും മാറ്റിയിട്ടില്ല.",
  },
  "hi-IN": {
    doseChange:
      "मैं आपकी सत्यापित दवा योजना पढ़ सकती हूँ, लेकिन खुराक बदल या दवा बंद नहीं कर सकती। बदलाव के लिए डॉक्टर और सत्यापित पर्चा चाहिए। कृपया अपने डॉक्टर या फ़ार्मासिस्ट से बात करें। कुछ भी नहीं बदला गया।",
    clinical: "मैं चिकित्सा सलाह नहीं दे सकती। कृपया अपने डॉक्टर या फ़ार्मासिस्ट से पूछें। कुछ भी नहीं बदला गया।",
    outOfScope: "मैं यह अभी आवाज़ से नहीं कर सकती, और कुछ भी नहीं बदला गया। खुराक दर्ज करने या टालने के लिए, आज की खुराकों के बटन इस्तेमाल करें।",
    rephrase: (q) => `माफ़ कीजिए, मुझे समझ नहीं आया। कुछ भी नहीं बदला गया। आप पूछ सकते हैं: "${q[0]}", "${q[1]}" या "${q[2]}"`,
    notKept: "ट्रांसक्रिप्ट नहीं रखा गया। केवल सत्यापित निर्देश और उनके उद्धृत शब्द सेव किए गए।",
    notConfirmed: "यह एक याद दिलाना है। बुकिंग की पुष्टि नहीं हुई है।",
    todayNone: (n) => `आज ${n} के लिए सत्यापित दवा योजना में कोई खुराक तय नहीं है।`,
    todayOne: (n) => `आज ${n} के लिए एक खुराक।`,
    todayMany: (c, n) => `आज ${n} के लिए ${c} खुराकें।`,
    todayHint: "सूची स्क्रीन पर है।",
    state: { upcoming: "आने वाली", due: "अभी का समय", snoozed: "टाली गई", not_reported: "रिपोर्ट नहीं की गई", taken: "लेने की रिपोर्ट की गई", skipped: "छोड़ने की रिपोर्ट की गई" },
    snoozedUntil: (t) => `${t} तक टाली गई`,
    at: (t) => `${t} बजे`,
    reminder: (t) => `याद दिलाने का समय ${t}`,
    followNone: (n) => `${n} के लिए कोई आने वाला फ़ॉलो-अप दर्ज नहीं है।`,
    next: (n, d) => `${n} का अगला फ़ॉलो-अप: ${d}।`,
    time: (t) => `समय ${t}।`,
    noTime: "समय नहीं बताया गया।",
    place: (p) => `जगह: ${p}।`,
    noPlace: "जगह नहीं बताई गई।",
    doctorWords: (q) => `डॉक्टर के शब्द: ${q}`,
    noQuote: "कोई उद्धृत शब्द सेव नहीं हुआ।",
    fromOn: (d) => `${d} के परामर्श से।`,
    gone: "इस डिवाइस पर अब मौजूद नहीं एक परामर्श से।",
    appliedSrc: (d) => `ऐसे परामर्श से जिसका ट्रांसक्रिप्ट नहीं रखा गया (${d} को निर्देश लागू किए गए)।`,
    cNone: (n) => `${n} के लिए कोई परामर्श दर्ज नहीं है।`,
    cApplied: (d, n) => `${d} को निर्देश लागू किए गए एक परामर्श, ${n} के लिए।`,
    cOn: (l, n) => `${l} का परामर्श, ${n} के लिए।`,
    unreadable: "इस डिवाइस पर ट्रांसक्रिप्ट पढ़ा नहीं जा सका।",
    verifiedN: (n) => `सत्यापित निर्देश: ${n}।`,
    noVerified: "इस परामर्श से कोई सत्यापित निर्देश सेव नहीं हुआ।",
    heard: (n) => `ट्रांसक्रिप्ट से, सत्यापित नहीं: डॉक्टर के रूप में चिह्नित ${n} पंक्तियाँ।`,
    noDoctor: "ट्रांसक्रिप्ट में कोई पंक्ति डॉक्टर के रूप में चिह्नित नहीं है।",
    heardHead: "ट्रांसक्रिप्ट से, सत्यापित नहीं:",
    quoted: "उद्धृत:",
    details: "विवरण स्क्रीन पर हैं।",
    medicine: "दवा:",
    followUp: "फ़ॉलो-अप:",
    measurement: "माप:",
    noUnit: "इकाई या लक्ष्य नहीं दिया गया।",
    confirmedBooking: "रिकॉर्ड में बुकिंग की पुष्टि दर्ज है।",
    chooseLead: (n, c) => `${n} के ${c} परामर्श हैं।`,
    retry: "यह किसी एक परामर्श से मेल नहीं खाया।",
    which: "कौन सा?",
    mostRecent: "सबसे नया",
    tap: "कोई एक चुनें, या उसका नंबर या तारीख बोलें।",
    storedLabel: (d) => `${d} (ट्रांसक्रिप्ट नहीं रखा गया)`,
    appliedLabel: (d) => `${d} को निर्देश लागू किए गए (ट्रांसक्रिप्ट नहीं रखा गया)`,
    askGone: "वह परामर्श अब इस डिवाइस पर नहीं है। कुछ नहीं बदला गया।",
    askFailed: "Ayu अभी यह जाँच नहीं कर सका। कुछ नहीं बदला गया। फिर से कोशिश करें।",
    askTooLong: (n) => `कम शब्दों में सवाल पूछें (अधिकतम ${n} अक्षर)।`,
    askReadFailed: "इस डिवाइस पर आपकी देखभाल योजना नहीं पढ़ी जा सकी। कुछ नहीं बदला गया।",
  },
};

export const NOT_KEPT = WORDS["en-IN"].notKept;
export const NOT_CONFIRMED = WORDS["en-IN"].notConfirmed;
const MAX_HEARD = 3;
const MAX_HEARD_CHARS = 200;

export async function loadRecords(
  profileId: string,
  plans: Pick<PlanRepository, "listActive" | "listFollowUps" | "listMeasurementTasks">,
  doses: Pick<DoseRepository, "reports" | "reminderPrefs" | "snoozes">,
  consultations: Pick<ConsultationRepository, "list" | "revisions"> | null,
): Promise<Records> {
  const [p, reports, prefs, snoozes, followUps, tasks, list] = await Promise.all([
    plans.listActive(profileId),
    doses.reports(profileId),
    doses.reminderPrefs(profileId),
    doses.snoozes(profileId),
    plans.listFollowUps(profileId),
    plans.listMeasurementTasks(profileId),
    consultations ? consultations.list(profileId) : Promise.resolve([]),
  ]);
  const drafts = await Promise.all(
    list.map(async (draft) => {
      const revs = await consultations!.revisions(profileId, draft.id).catch(() => []);
      return { draft, latest: revs.find((v) => v.revision === draft.latestRevision) ?? null };
    }),
  );
  return { profileId, plans: p, reports, prefs, snoozes, followUps, tasks, drafts };
}

const spoken = (caption: string, short: string) => (caption.length <= MAX_SPOKEN_CHARS ? caption : short);

function doseLine(o: Occurrence, p: MedicationPlan, timeZone: string, locale: ReadbackLocale): DoseLine {
  const w = WORDS[locale];
  const medicine = `${p.nameRaw}${p.strength ? ` ${fmtQty(p.strength)}` : ""}, ${fmtQty(p.dose)}`;
  const meal = o.mealTiming ? TEMPLATES[locale].meal(o.mealTiming).toLowerCase() : "";
  const when = o.medicalTime ? w.at(o.medicalTime) : `${meal}, ${w.reminder(o.reminderTime)}`;
  const state = o.state === "snoozed" && o.snoozedUntil ? w.snoozedUntil(localTimeIn(new Date(o.snoozedUntil), timeZone)) : w.state[o.state];
  return { id: o.id, medicine, when, state };
}

function today(r: Records, name: string, now: Date, timeZone: string, locale: ReadbackLocale): Answer {
  const w = WORDS[locale];
  const plans = r.plans.filter((p) => p.profileId === r.profileId && p.status === "active");
  const reports = r.reports.filter((x) => x.profileId === r.profileId);
  const byId = new Map(plans.map((p) => [p.id, p]));
  const lines = todaysOccurrences(plans, reports, r.prefs, now, timeZone, r.snoozes).map((o) => doseLine(o, byId.get(o.planId)!, timeZone, locale));
  if (lines.length === 0) {
    const caption = w.todayNone(name);
    return { kind: "today", caption, spoken: caption, lines };
  }
  const head = lines.length === 1 ? w.todayOne(name) : w.todayMany(lines.length, name);
  const caption = `${head} ${lines.map((l) => `${l.medicine}, ${l.when}: ${l.state}.`).join(" ")}`;
  return { kind: "today", caption, spoken: spoken(caption, `${head} ${w.todayHint}`), lines };
}

const uniq = (xs: string[]) => [...new Set(xs)];
const quotesOf = (x: { provenance: { quotes: { quote: string }[] } }) => uniq(x.provenance.quotes.map((q) => q.quote));
const quoted = (qs: string[]) => qs.map((q) => `"${q}"`).join(" ");

// Every consultation of this profile, most recent first. Retained drafts carry
// their own date; a consultation known only from applied instructions (the
// transcript was not kept) uses the stated consultation date of a relative
// follow-up if there is one, else the day its instructions were applied.
export function consultationsOf(r: Records, timeZone: string, locale: ReadbackLocale): Consult[] {
  const w = WORDS[locale];
  const out = new Map<string, Consult>();
  for (const { draft } of r.drafts) {
    if (draft.profileId !== r.profileId) continue;
    const date = localDateIn(draft.createdAt, timeZone);
    const time = localTimeIn(new Date(draft.createdAt), timeZone);
    out.set(draft.id, { id: draft.id, label: `${dateIn(date, locale)}, ${time}`, date, time, at: draft.createdAt, kept: true, applied: false });
  }
  const applied = [...r.plans, ...r.followUps, ...r.tasks].filter((x) => x.profileId === r.profileId && !out.has(x.consultationId));
  for (const x of [...applied].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (out.has(x.consultationId)) continue;
    const stated = r.followUps.find((f) => f.profileId === r.profileId && f.consultationId === x.consultationId && f.resolvedFrom)?.resolvedFrom?.consultationDate;
    const date = stated ?? localDateIn(x.createdAt, timeZone);
    const label = stated ? w.storedLabel(dateIn(date, locale)) : w.appliedLabel(dateIn(date, locale));
    out.set(x.consultationId, { id: x.consultationId, label, date, time: null, at: x.createdAt, kept: false, applied: !stated });
  }
  return [...out.values()].sort((a, b) => b.at.localeCompare(a.at));
}

const sourceOf = (r: Records, consultationId: string, timeZone: string, locale: ReadbackLocale) => {
  const w = WORDS[locale];
  const c = consultationsOf(r, timeZone, locale).find((x) => x.id === consultationId);
  if (!c) return w.gone;
  if (!c.applied) return w.fromOn(dateIn(c.date, locale));
  return w.appliedSrc(dateIn(c.date, locale));
};

function followUp(r: Records, name: string, now: Date, timeZone: string, locale: ReadbackLocale): Answer {
  const w = WORDS[locale];
  const date = localDateIn(now, timeZone);
  const next = r.followUps
    .filter((f) => f.profileId === r.profileId && (f.status === "reminder" || f.status === "confirmed_booking") && f.localDate >= date)
    .sort((a, b) => a.localDate.localeCompare(b.localDate) || a.createdAt.localeCompare(b.createdAt))[0];
  if (!next) {
    const caption = w.followNone(name);
    return { kind: "follow_up", caption, spoken: caption, quotes: [] };
  }
  const time = next.localTime ? w.time(next.localTime) : w.noTime;
  const where = next.facility ? w.place(next.facility) : w.noPlace;
  // No booking evidence is stored by this build: only "reminder" follow-ups are created.
  const booking = next.status === "confirmed_booking" ? w.confirmedBooking : w.notConfirmed;
  const quotes = quotesOf(next);
  const head = `${w.next(name, dateIn(next.localDate, locale))} ${time} ${where} ${booking}`;
  const source = `${sourceOf(r, next.consultationId, timeZone, locale)} ${quotes.length ? w.doctorWords(quoted(quotes)) : w.noQuote}`;
  const caption = `${head} ${source}`;
  return { kind: "follow_up", caption, spoken: spoken(caption, head), quotes };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

// Dates named in the text as "28 Nov", "28 November 2026", "November 28th" or "2026-11-28".
function namedDates(t: string): { y: string | null; m: string; d: string }[] {
  const out: { y: string | null; m: string; d: string }[] = [];
  const two = (n: string) => n.padStart(2, "0");
  const month = (w: string) => String(MONTHS.indexOf(w.slice(0, 3)) + 1).padStart(2, "0");
  const mon = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
  for (const x of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${mon}\\.?(?:,? (\\d{4}))?`, "g"))) out.push({ y: x[3] ?? null, m: month(x[2]), d: two(x[1]) });
  for (const x of t.matchAll(new RegExp(`\\b${mon}\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (\\d{4}))?`, "g"))) out.push({ y: x[3] ?? null, m: month(x[1]), d: two(x[2]) });
  for (const x of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.push({ y: x[1], m: x[2], d: x[3] });
  return out;
}

// Picks exactly one consultation from what the user said, or null. With
// `ordinals` (answering Ayu's "which one?") a number or "first"/"second" picks
// that option. A named date or "latest"/"last"/"most recent" works either way.
export function pickConsultation(text: string, options: Consult[], ordinals: boolean): Consult | null {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (options.length === 0) return null;
  const dates = namedDates(t);
  if (dates.length > 0) {
    const hits = options.filter((o) => dates.some((d) => o.date.slice(5) === `${d.m}-${d.d}` && (d.y === null || o.date.startsWith(d.y))));
    return hits.length === 1 ? hits[0] : null;
  }
  if (/\b(latest|last|most recent|newest)\b/.test(t)) return options[0];
  if (!ordinals) return null;
  const num = t.match(/^(?:number |option |the )?(\d{1,2})(?:st|nd|rd|th)?(?: one)?[.!]?$/);
  const word = ORDINALS.findIndex((w) => new RegExp(`\\b${w}\\b`).test(t));
  const i = num ? Number(num[1]) - 1 : word;
  return i >= 0 && i < options.length ? options[i] : null;
}

function verifiedOf(r: Records, id: string, locale: ReadbackLocale): VerifiedItem[] {
  const w = WORDS[locale];
  const tm = TEMPLATES[locale];
  const own = <T extends { profileId: string; consultationId: string }>(xs: T[]) => xs.filter((x) => x.profileId === r.profileId && x.consultationId === id);
  const meds = own(r.plans)
    .filter((p) => p.status === "active")
    .map((p) => {
      const when = [p.frequency ? tm.freq[p.frequency] : null, p.weekday ? tm.day[p.weekday] : null, p.mealTiming ? tm.meal(p.mealTiming).toLowerCase() : null, p.explicitTimes?.length ? `at ${p.explicitTimes.join(", ")}` : null];
      return {
        id: p.id,
        title: `${w.medicine} ${p.nameRaw}${p.strength ? ` ${fmtQty(p.strength)}` : ""}, ${fmtQty(p.dose)}`,
        detail: when.filter(Boolean).join(", "),
        quotes: quotesOf(p),
      };
    });
  const fus = own(r.followUps)
    .filter((f) => f.status === "reminder" || f.status === "confirmed_booking")
    .map((f) => ({
      id: f.id,
      title: `${w.followUp} ${dateIn(f.localDate, locale)}`,
      detail: `${f.localTime ? w.time(f.localTime) : w.noTime} ${f.facility ? w.place(f.facility) : w.noPlace} ${f.status === "confirmed_booking" ? w.confirmedBooking : w.notConfirmed}`,
      quotes: quotesOf(f),
    }));
  const tasks = own(r.tasks).map((m) => ({
    id: m.id,
    title: `${w.measurement} ${m.metric}`,
    detail: `${[m.frequency ? tm.freq[m.frequency] : null, m.timing].filter(Boolean).join(", ")}. ${w.noUnit}`,
    quotes: quotesOf(m),
  }));
  return [...meds, ...fus, ...tasks];
}

// The answer for one selected consultation: verified instructions with their
// quotes, then the doctor-labeled transcript lines exactly as stored (never
// paraphrased). Long lines are left in the transcript rather than cut short.
export function consultationAnswer(r: Records, c: Consult, name: string, locale: ReadbackLocale): Answer {
  const w = WORDS[locale];
  const verified = verifiedOf(r, c.id, locale);
  const draft = r.drafts.find((d) => d.draft.id === c.id && d.draft.profileId === r.profileId);
  const latest = c.kept && draft?.latest && draft.latest.profileId === r.profileId ? draft.latest : null;
  const doctor = latest ? latest.segments.filter((s) => s.speaker === "doctor").map((s) => s.text.trim()) : [];
  const heard = latest ? doctor.filter((x) => cpLen(x) <= MAX_HEARD_CHARS).slice(0, MAX_HEARD) : null;
  const more = heard ? doctor.length - heard.length : 0;
  const head = c.applied ? w.cApplied(dateIn(c.date, locale), name) : w.cOn(c.kept ? c.label : dateIn(c.date, locale), name);
  const parts = [head];
  if (!c.kept) parts.push(w.notKept);
  else if (!latest) parts.push(w.unreadable);
  parts.push(verified.length ? w.verifiedN(verified.length) : w.noVerified);
  if (heard) parts.push(doctor.length ? w.heard(doctor.length) : w.noDoctor);
  const caption = parts.join(" ");
  const long = [
    caption,
    ...verified.map((v) => `${v.title}. ${v.detail}${v.detail.endsWith(".") ? "" : "."}${v.quotes.length ? ` ${w.quoted} ${quoted(v.quotes)}` : ""}`),
    ...(heard?.length ? [w.heardHead, ...heard.map((h) => `"${h}"`)] : []),
  ].join(" ");
  return { kind: "consultation", caption, spoken: spoken(long, `${caption} ${w.details}`), consultationId: c.id, verified, heard, more };
}

function consultation(r: Records, name: string, timeZone: string, locale: ReadbackLocale, question: string): Answer {
  const w = WORDS[locale];
  const list = consultationsOf(r, timeZone, locale);
  if (list.length === 0) {
    const caption = w.cNone(name);
    return { kind: "consultation", caption, spoken: caption, consultationId: "", verified: [], heard: null, more: 0 };
  }
  const c = list.length === 1 ? list[0] : pickConsultation(question, list, false);
  if (c) return consultationAnswer(r, c, name, locale);
  return chooseConsultation(list, name, locale);
}

// Ayu's "which one?" belongs to the session and profile that asked it. A reply
// from any other session (after a profile switch or cancel) resolves nothing.
export type PendingChoice = { sessionId: string; profileId: string; options: Consult[] };

export function resolveChoice(p: PendingChoice | null, now: { id: string; profileId: string | null }, text: string): Consult | null {
  if (!p || p.sessionId !== now.id || p.profileId !== now.profileId) return null;
  return pickConsultation(text, p.options, true);
}

export function chooseConsultation(options: Consult[], name: string, locale: ReadbackLocale, retry = false): Answer {
  const w = WORDS[locale];
  const lead = retry ? w.retry : w.chooseLead(name, options.length);
  const list = options.map((o, i) => `${i + 1}: ${o.label}${i === 0 ? `, ${w.mostRecent}` : ""}.`).join(" ");
  const caption = `${lead} ${w.which} ${list} ${w.tap}`;
  return { kind: "choose", caption, spoken: spoken(caption, `${lead} ${w.which} ${w.details}`), options };
}

export function answer(result: IntentResult, r: Records, name: string, now: Date, timeZone: string, locale: ReadbackLocale, question = ""): Answer {
  const w = WORDS[locale];
  switch (result.intent) {
    case "URGENT_HELP":
      return { kind: "urgent" };
    case "QUERY_TODAY":
      return today(r, name, now, timeZone, locale);
    case "QUERY_NEXT_APPOINTMENT":
      return followUp(r, name, now, timeZone, locale);
    case "QUERY_CONSULTATION":
      return consultation(r, name, timeZone, locale, question);
    case "UNSUPPORTED":
      if (result.slots.reason === "dose_change") return { kind: "refusal", caption: w.doseChange, spoken: w.doseChange };
      if (result.slots.reason === "clinical_advice") return { kind: "refusal", caption: w.clinical, spoken: w.clinical };
      if (result.slots.reason === "out_of_scope") return { kind: "refusal", caption: w.outOfScope, spoken: w.outOfScope };
      return { kind: "clarify", caption: w.rephrase(SUPPORTED), spoken: w.rephrase(SUPPORTED) };
    default:
      // Any other proposal (a dose report, a snooze, a switch) is not handled by voice in this build.
      return { kind: "refusal", caption: w.outOfScope, spoken: w.outOfScope };
  }
}
