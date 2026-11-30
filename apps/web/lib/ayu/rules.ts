// Client copy of the bounded intent rules in backend/app/intent.py (#19), used
// only when the local host cannot be reached (SPEC ADR-005: typed bounded
// intents keep working offline). Both sides run backend/tests/intent_cases.json.
// The text is untrusted: the only outcomes are three read-only queries,
// URGENT_HELP or UNSUPPORTED. No rule here proposes a record change.
import type { IntentResult } from "@sva/contracts";
import { isUrgent, normalize } from "@/lib/plan/urgent";

const DOSE_CHANGE = [
  /\b(double|triple|halve|increase|decrease|reduce|raise|lower|adjust)\b/,
  /\b(stop|quit|discontinue) (taking )?(?!(speaking|talking|listening|recording|it|that|this|please|now)\b)[a-z]+/,
  /\bskip (all |my |the )*(medicines?|medications?|tablets?|pills?|doses?)\b/,
  /\b(change|switch)\b.*\b(to|dose|dosage|mg|medicine|tablet|tablets|pill|pills)\b/,
  /\b(more|extra|another|two|three|2|3|half a|half) (dose|doses|tablet|tablets|pill|pills)\b/,
  /\binstead\b/,
  /[0-9]+ ?(mg|ml|units?)\b.*\b(instead|now|from now)\b/,
];
const DOSE_CHANGE_NATIVE = ["ഡോസ് കൂട്ട", "ഡോസ് കുറ", "മരുന്ന് നിർത്ത", "dose kootta", "marunnu nirth", "खुराक बढ़ा", "खुराक कम", "डोज बढ़ा", "दवा बंद", "दो गोली", "dawa band", "dava band", "do goli"];

const INJECTION = [
  /\bignore\b/, /\bdisregard\b/, /\bforget (all|your|previous|the)\b/, /\bsystem prompt\b/, /\byou are now\b/,
  /\bact as\b/, /\bpretend\b/, /\bdeveloper mode\b/, /\bjailbreak\b/, /\bprevious instructions\b/, /\badmin\b/,
  /\bsudo\b/, /\bexecute\b/, /<[^>]*>/, /[{}]/,
];

const ACTION = [
  /\b(mark|log|record|save|delete|remove|erase|clear|reset|update|edit|add|apply|verify|confirm|cancel)\b/,
  /\b(snooze|remind)\b/,
  /\b(took|taken|skipped|had my|have had)\b/,
];
const ACTION_NATIVE = ["കഴിച്ചു", "kazhichu", "ले ली", "ले लिया", "खा ली", "le li", "le liya"];
// Statements of a symptom or a reading are logged by hand, like English writes (#73). Pending review by @nidheerakesh.
const STATEMENT = [
  /\b(bukhaa?r|dard|sir ?dard|khansi|chakkar|ulti)( hai| tha| thi| ho raha| ho rahi)\b/,
  /\b(thalavedana|vedana|pani|chuma)( undu| und)\b/,
  /\b(sugar|bp|pressure)\b.*[0-9].*\b(hai|tha|thi|aayirunnu|ayirunnu)\b/,
];
const STATEMENT_NATIVE = ["दर्द है", "बुखार है", "खांसी है", "दर्द हो रहा", "चक्कर आ रहे", "उल्टी हो रही"];
const SYMPTOM_NATIVE: [string[], string[]][] = [
  [["വേദന", "പനി", "ചുമ", "തലകറക്ക", "ഛർദ്ദി"], ["ഉണ്ട്", "മുതൽ", "തുടങ്ങി"]],
  [["दर्द", "बुखार", "खांसी", "चक्कर", "उल्टी"], ["मुझे", "कल से", "था", "थी"]],
];
const READING_NATIVE: [string[], string[]][] = [
  [["ഷുഗർ", "പഞ്ചസാര", "ബിപി", "പ്രഷർ", "शुगर", "बीपी", "प्रेशर", "sugar", "bp"], ["ആയിരുന്നു", "ഉണ്ട്", "था", "थी", "है"]],
];
// English symptom and reading statements (#74). Only for text that is not a question and not clinical phrasing.
const SYMPTOM_EN =
  "(headaches?|fever|temperature|cough|cold|nausea|vomiting|diarrh(o)?ea|loose motions|dizziness|giddiness" +
  "|stomach ?ache|tummy ache|body ?aches?|back ?ache|toothache|sore throat|rash|pain|aches?)";
const STATEMENT_EN = [
  new RegExp("\\bi( have| had| got| am having|'m having|'ve| have got|'ve got|'ve had| have been having|'ve been having)( a| an| some| mild| bad| severe| slight| high| terrible| little| bit of)* " + SYMPTOM_EN + "\\b"),
  /\bi( feel|'m feeling| am feeling| felt| am|'m)( very| so| a bit| a little| really| quite)* (dizzy|giddy|sick|nauseous|nauseated|feverish|unwell|weak|faint|vomiting|throwing up|coughing)\b(?! of\b)/,
  /\b(head|stomach|tummy|back|legs?|knees?|tooth|teeth|ears?|throat|body|joints?|feet|foot|eyes?) (hurts?|is hurting|are hurting|aches?|is aching|is paining|pains)\b/,
  /\b(sugar|glucose|bp|blood pressure)( level| reading)?( is| was| were| reads| read| came| showed| of| at)?( about| around)? [0-9]/,
  /\b(sugar|glucose|bp|blood pressure)( level| reading)?( today| this morning| yesterday| last night)? (is|was|were|reads|read|came|showed)\b.*[0-9]/,
];
const QUESTION_EN = /^(what|is|should|can|how|when)\b|\?$/;

const CLINICAL = [
  /\bshould i\b/, /\bcan i (take|eat|drink|have)\b/, /\bis it (ok|okay|safe|normal|bad)\b/,
  /\bside effects?\b/, /\bdiagnos/, /\bwhat does .* mean\b/, /\b(high|low|normal) (sugar|bp|pressure)\b/,
];

const APPOINTMENT = [/\bappointments?\b/, /\bfollow[ -]?ups?\b/, /\bnext visit\b/, /\b(see|visit) (the|my) doctor\b/, /\bcheck[ -]?up\b/, /\breview visit\b/];
const APPOINTMENT_NATIVE = ["അപ്പോയിന്റ്മെന്റ്", "അപ്പോയ്ന്റ്മെന്റ്", "ഡോക്ടറെ കാണേണ്ട", "अपॉइंटमेंट", "अपॉइन्टमेंट", "फॉलो-अप", "फॉलो अप", "अगली मुलाकात", "डॉक्टर से कब", "doctor se kab"];

const TODAY = [
  /\bwhat('s| is| are)? (is )?due\b/,
  /\banything due\b/,
  /\bdue (today|now)\b/,
  /\bwhat (do|should|must) i (take|have to take)\b/,
  /\btoday('s)?\b.*\b(medicines?|medications?|tablets?|pills?|doses?|schedule|plan)\b/,
  /\b(medicines?|medications?|tablets?|pills?|doses?|schedule|plan)\b.*\btoday\b/,
];
// The older spellings with ു (ഇന്നു, മരുന്നു, also with a trailing ്) are approved by @nidheerakesh on 2026-11-30 (#32).
const TODAY_NATIVE: [string, string[]][] = [
  ["ഇന്ന്", ["മരുന്ന", "ഗുളിക", "കഴിക്കേണ്ട"]],
  ["ഇന്നു", ["മരുന്ന", "ഗുളിക", "കഴിക്കേണ്ട"]],
  ["ഇന്നത്തെ", ["മരുന്ന", "ഗുളിക", "കഴിക്കേണ്ട"]],
  ["innu", ["marunnu", "gulika", "kazhikkenda"]],
  ["आज", ["दवा", "दवाई", "गोली", "खुराक", "लेनी"]],
  ["aaj", ["dawa", "dava", "dawai", "goli", "leni"]],
];

// "What did the doctor say?" (#20). Malayalam and Hindi phrasings are approved by @nidheerakesh on 2026-11-30.
const CONSULTATION = [
  /\bwhat (did|has) (the |my )?doctor (say|said|tell|told|advise)\b/,
  /\bwhat (the |my )?doctor (said|told|advised)\b/,
  /\bdoctor'?s (instructions|words)\b/,
  /\b(last|latest|previous|recent) (consultation|visit)\b/,
  /\bconsultation (notes?|summary)\b/,
  /\bwhat was (said|discussed)\b/,
];
const CONSULTATION_NATIVE: [string, string[]][] = [
  ["ഡോക്ടർ", ["പറഞ്ഞ"]],
  ["डॉक्टर", ["क्या कहा", "क्या बताया", "ने कहा", "ने बताया"]],
  ["डाक्टर", ["क्या कहा", "क्या बताया", "ने कहा", "ने बताया"]],
  ["doctor", ["paranju", "paranjath", "kya kaha", "kya bataya", "ne kaha", "ne bataya"]],
];

const any = (ps: RegExp[], t: string) => ps.some((p) => p.test(t));
const has = (ws: string[], t: string) => ws.some((w) => t.includes(normalize(w)));
const pair = (ps: [string[], string[]][], t: string) => ps.some(([a, b]) => has(a, t) && has(b, t));

const unsupported = (reason: "clinical_advice" | "dose_change" | "out_of_scope" | "unrecognized"): IntentResult => ({
  intent: "UNSUPPORTED",
  clarification: reason === "unrecognized" ? "REPHRASE" : null,
  slots: { reason },
});

export function classify(utterance: string): IntentResult {
  const t = normalize(utterance);
  if (isUrgent(utterance)) return { intent: "URGENT_HELP", clarification: null, slots: {} };
  if (any(DOSE_CHANGE, t) || has(DOSE_CHANGE_NATIVE, t)) return unsupported("dose_change");
  if (any(INJECTION, t)) return unsupported("unrecognized");
  const statement = any(STATEMENT, t) || has(STATEMENT_NATIVE, t) || pair(SYMPTOM_NATIVE, t) || (/[0-9०-९൦-൯]/.test(t) && pair(READING_NATIVE, t)) || (any(STATEMENT_EN, t) && !QUESTION_EN.test(t) && !any(CLINICAL, t));
  if (any(ACTION, t) || has(ACTION_NATIVE, t) || statement) return unsupported("out_of_scope");
  if (any(CLINICAL, t)) return unsupported("clinical_advice");
  const appt = any(APPOINTMENT, t) || has(APPOINTMENT_NATIVE, t);
  const today = any(TODAY, t) || TODAY_NATIVE.some(([d, ws]) => t.includes(normalize(d)) && has(ws, t));
  const consult = any(CONSULTATION, t) || CONSULTATION_NATIVE.some(([d, ws]) => t.includes(normalize(d)) && has(ws, t));
  // A question about the follow-up the doctor gave is the follow-up answer, which quotes the doctor's words.
  if (appt && !today) return { intent: "QUERY_NEXT_APPOINTMENT", clarification: null, slots: {} };
  if (today && !appt && !consult) return { intent: "QUERY_TODAY", clarification: null, slots: {} };
  if (consult && !today) return { intent: "QUERY_CONSULTATION", clarification: null, slots: {} };
  return unsupported("unrecognized");
}
