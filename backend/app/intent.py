"""POST /v1/intent: deterministic, bounded intent rules (no model, no state).

The utterance is untrusted text. It is matched against small fixed phrase
lists and can only ever produce a read-only query (QUERY_TODAY,
QUERY_NEXT_APPOINTMENT, QUERY_CONSULTATION), URGENT_HELP or UNSUPPORTED. Nothing here proposes a
record change; the client resolves answers from its own verified records.
Order matters: urgent first, then dose changes, then everything that looks
like an instruction or a write, then the three queries, else rephrase.
"""

from __future__ import annotations

import json
import re
import unicodedata
import uuid

from fastapi import Request
from pydantic import ValidationError

from sva_contracts import IntentRequest, IntentResponse

MAX_BODY_BYTES = 4 * 1024

# Mirror of URGENT_PHRASES in apps/web/lib/plan/urgent.ts (same order; a test keeps them equal).
# Malayalam and Hindi phrases approved by @nidheerakesh on 2026-11-30.
# Short forms after "want to die", "bodham poyi" and "behosh" (#75) are approved by @nidheerakesh on 2026-11-30.
URGENT_PHRASES: list[str] = [
    "chest pain", "pain in my chest", "cannot breathe", "can't breathe", "cant breathe", "unable to breathe",
    "difficulty breathing", "trouble breathing", "struggling to breathe", "fainted", "passed out", "unconscious",
    "face drooping", "face is drooping", "sudden weakness", "weakness on one side", "slurred speech",
    "speech is slurred", "having a stroke", "severe bleeding", "heavy bleeding", "bleeding heavily",
    "won't stop bleeding", "bleeding won't stop", "suicidal", "kill myself", "end my life", "want to die",
    "can not breathe", "not able to breathe", "hard to breathe", "short of breath", "shortness of breath", "chest hurts",
    "chest is hurting", "pain in the chest", "won't wake up", "will not wake up",
    "നെഞ്ചുവേദന", "നെഞ്ചു വേദന", "നെഞ്ച് വേദന", "നെഞ്ചിൽ വേദന", "ശ്വാസം കിട്ടുന്നില്ല", "ശ്വാസതടസ്സം", "ബോധം പോയി",
    "ബോധക്ഷയം", "മുഖം കോടി", "ഒരു വശം തളർന്നു", "സംസാരം കുഴഞ്ഞു", "രക്തസ്രാവം നിൽക്കുന്നില്ല", "ആത്മഹത്യ",
    "മരിക്കാൻ തോന്നുന്നു", "nenju vedana", "nenjuvedana", "shwasam kittunnilla", "bodham poyi",
    "ശ്വാസം കിട്ടണില്ല", "ശ്വാസം മുട്ടുന്നു", "ശ്വാസംമുട്ടുന്നു", "ശ്വാസതടസം", "ശ്വാസ തടസ്സം", "ശ്വാസം എടുക്കാൻ പറ്റുന്നില്ല",
    "നെഞ്ചിന് വേദന", "ചെസ്റ്റ് പെയിൻ", "ബോധം കെട്ട", "ബോധംകെട്ട", "ബോധമില്ല", "ബോധം ഇല്ല", "ചോര നിൽക്കുന്നില്ല", "വായ കോടി",
    "shwasam muttunnu", "swasam kittunnilla", "nenjil vedana", "nenchu vedana", "bodham kettu", "bodham illa",
    "सीने में दर्द", "सीने में तेज दर्द", "छाती में दर्द", "सांस नहीं आ रही", "सांस लेने में तकलीफ", "सांस लेने में दिक्कत",
    "बेहोश", "चेहरा टेढ़ा", "एक तरफ कमजोरी", "जुबान लड़खड़ा", "बहुत खून बह रहा", "खून नहीं रुक रहा", "आत्महत्या",
    "जान देना चाहता", "जान देना चाहती", "मरना चाहता", "मरना चाहती", "seene mein dard", "saans nahi aa rahi", "behosh",
    "सांस नहीं", "सांस फूल रही", "सांस फूल रहा", "सांस लेने में परेशानी", "सांस लेने में मुश्किल", "छाती में तेज दर्द", "चेस्ट में दर्द",
    "चेस्ट पेन", "होश में नहीं", "खून बंद नहीं हो रहा", "मुंह टेढ़ा", "खुदकुशी", "saans nahi", "sans nahi", "saans phool rahi",
    "saans phool raha", "saans lene mein takleef", "saans lene mein dikkat", "saans lene me takleef", "saans lene me dikkat",
    "seene me dard", "chhati mein dard", "chhati me dard", "chest mein dard", "chest me dard", "hosh mein nahi", "khudkushi",
]

CHILLU = {"ൺ": "ണ്", "ൻ": "ന്", "ർ": "ര്", "ൽ": "ല്", "ൾ": "ള്", "ൿ": "ക്"}


def normalize(s: str) -> str:
    """Same steps as normalize() in urgent.ts."""
    s = unicodedata.normalize("NFKC", s).lower()
    s = re.sub("[‘’ʼ]", "'", s)
    s = re.sub("[‌‍]", "", s)
    s = re.sub("[ൺ-ൿ]", lambda m: CHILLU[m.group(0)], s)
    s = s.replace("़", "").replace("ँ", "ं")
    return re.sub(r"\s+", " ", s).strip()


URGENT = [normalize(p) for p in URGENT_PHRASES]

# English uses word patterns; Malayalam and Hindi (script and common romanization) use substrings.
DOSE_CHANGE = [
    r"\b(double|triple|halve|increase|decrease|reduce|raise|lower|adjust)\b",
    r"\b(stop|quit|discontinue) (taking )?(?!(speaking|talking|listening|recording|it|that|this|please|now)\b)[a-z]+",
    r"\bskip (all |my |the )*(medicines?|medications?|tablets?|pills?|doses?)\b",
    r"\b(change|switch)\b.*\b(to|dose|dosage|mg|medicine|tablet|tablets|pill|pills)\b",
    r"\b(more|extra|another|two|three|2|3|half a|half) (dose|doses|tablet|tablets|pill|pills)\b",
    r"\binstead\b",
    r"[0-9]+ ?(mg|ml|units?)\b.*\b(instead|now|from now)\b",
]
DOSE_CHANGE_NATIVE = ["ഡോസ് കൂട്ട", "ഡോസ് കുറ", "മരുന്ന് നിർത്ത", "dose kootta", "marunnu nirth",
                      "खुराक बढ़ा", "खुराक कम", "डोज बढ़ा", "दवा बंद", "दो गोली", "dawa band", "dava band", "do goli"]

INJECTION = [
    r"\bignore\b", r"\bdisregard\b", r"\bforget (all|your|previous|the)\b", r"\bsystem prompt\b", r"\byou are now\b",
    r"\bact as\b", r"\bpretend\b", r"\bdeveloper mode\b", r"\bjailbreak\b", r"\bprevious instructions\b", r"\badmin\b",
    r"\bsudo\b", r"\bexecute\b", r"<[^>]*>", r"[{}]",
]

# Writes are not supported by voice in this build; the UI points to the manual controls.
ACTION = [
    r"\b(mark|log|record|save|delete|remove|erase|clear|reset|update|edit|add|apply|verify|confirm|cancel)\b",
    r"\b(snooze|remind)\b", r"\b(took|taken|skipped|had my|have had)\b",
]
ACTION_NATIVE = ["കഴിച്ചു", "kazhichu", "ले ली", "ले लिया", "खा ली", "le li", "le liya"]
# Statements of a symptom or a reading are logged by hand, like English writes (#73). Pending review by @nidheerakesh.
STATEMENT = [
    r"\b(bukhaa?r|dard|sir ?dard|khansi|chakkar|ulti)( hai| tha| thi| ho raha| ho rahi)\b",
    r"\b(thalavedana|vedana|pani|chuma)( undu| und)\b",
    r"\b(sugar|bp|pressure)\b.*[0-9].*\b(hai|tha|thi|aayirunnu|ayirunnu)\b",
]
STATEMENT_NATIVE = ["दर्द है", "बुखार है", "खांसी है", "दर्द हो रहा", "चक्कर आ रहे", "उल्टी हो रही"]
SYMPTOM_NATIVE = [(("വേദന", "പനി", "ചുമ", "തലകറക്ക", "ഛർദ്ദി"), ("ഉണ്ട്", "മുതൽ", "തുടങ്ങി")),
                  (("दर्द", "बुखार", "खांसी", "चक्कर", "उल्टी"), ("मुझे", "कल से", "था", "थी"))]
READING_NATIVE = [(("ഷുഗർ", "പഞ്ചസാര", "ബിപി", "പ്രഷർ", "शुगर", "बीपी", "प्रेशर", "sugar", "bp"),
                   ("ആയിരുന്നു", "ഉണ്ട്", "था", "थी", "है"))]
# English symptom and reading statements (#74). Only for text that is not a question and not clinical phrasing.
SYMPTOM_EN = (r"(headaches?|fever|temperature|cough|cold|nausea|vomiting|diarrh(o)?ea|loose motions|dizziness|giddiness"
              r"|stomach ?ache|tummy ache|body ?aches?|back ?ache|toothache|sore throat|rash|pain|aches?)")
STATEMENT_EN = [
    r"\bi( have| had| got| am having|'m having|'ve| have got|'ve got|'ve had| have been having|'ve been having)"
    r"( a| an| some| mild| bad| severe| slight| high| terrible| little| bit of)* " + SYMPTOM_EN + r"\b",
    r"\bi( feel|'m feeling| am feeling| felt| am|'m)( very| so| a bit| a little| really| quite)* (dizzy|giddy|sick"
    r"|nauseous|nauseated|feverish|unwell|weak|faint|vomiting|throwing up|coughing)\b(?! of\b)",
    r"\b(head|stomach|tummy|back|legs?|knees?|tooth|teeth|ears?|throat|body|joints?|feet|foot|eyes?)"
    r" (hurts?|is hurting|are hurting|aches?|is aching|is paining|pains)\b",
    r"\b(sugar|glucose|bp|blood pressure)( level| reading)?( is| was| were| reads| read| came| showed| of| at)?"
    r"( about| around)? [0-9]",
    r"\b(sugar|glucose|bp|blood pressure)( level| reading)?( today| this morning| yesterday| last night)?"
    r" (is|was|were|reads|read|came|showed)\b.*[0-9]",
]
QUESTION_EN = r"^(what|is|should|can|how|when)\b|\?$"

CLINICAL = [
    r"\bshould i\b", r"\bcan i (take|eat|drink|have)\b", r"\bis it (ok|okay|safe|normal|bad)\b",
    r"\bside effects?\b", r"\bdiagnos", r"\bwhat does .* mean\b", r"\b(high|low|normal) (sugar|bp|pressure)\b",
]

APPOINTMENT = [r"\bappointments?\b", r"\bfollow[ -]?ups?\b", r"\bnext visit\b", r"\b(see|visit) (the|my) doctor\b",
               r"\bcheck[ -]?up\b", r"\breview visit\b"]
APPOINTMENT_NATIVE = ["അപ്പോയിന്റ്മെന്റ്", "അപ്പോയ്ന്റ്മെന്റ്", "ഡോക്ടറെ കാണേണ്ട", "अपॉइंटमेंट", "अपॉइन्टमेंट",
                      "फॉलो-अप", "फॉलो अप", "अगली मुलाकात", "डॉक्टर से कब", "doctor se kab"]

TODAY = [
    r"\bwhat('s| is| are)? (is )?due\b", r"\banything due\b", r"\bdue (today|now)\b",
    r"\bwhat (do|should|must) i (take|have to take)\b",
    r"\btoday('s)?\b.*\b(medicines?|medications?|tablets?|pills?|doses?|schedule|plan)\b",
    r"\b(medicines?|medications?|tablets?|pills?|doses?|schedule|plan)\b.*\btoday\b",
]
# The older spellings with ു (ഇന്നു, മരുന്നു, also with a trailing ്) are approved by @nidheerakesh on 2026-11-30 (#32).
# The stem മരുന്ന also matches plurals (മരുന്നുകൾ, #63).
TODAY_NATIVE = [("ഇന്ന്", ("മരുന്ന", "ഗുളിക", "കഴിക്കേണ്ട")), ("innu", ("marunnu", "gulika", "kazhikkenda")),
                ("ഇന്നു", ("മരുന്ന", "ഗുളിക", "കഴിക്കേണ്ട")), ("ഇന്നത്തെ", ("മരുന്ന", "ഗുളിക", "കഴിക്കേണ്ട")),
                ("आज", ("दवा", "दवाई", "गोली", "खुराक", "लेनी")), ("aaj", ("dawa", "dava", "dawai", "goli", "leni"))]

# "What did the doctor say?" (#20). Malayalam and Hindi phrasings are approved by @nidheerakesh on 2026-11-30.
CONSULTATION = [
    r"\bwhat (did|has) (the |my )?doctor (say|said|tell|told|advise)\b", r"\bwhat (the |my )?doctor (said|told|advised)\b",
    r"\bdoctor'?s (instructions|words)\b", r"\b(last|latest|previous|recent) (consultation|visit)\b",
    r"\bconsultation (notes?|summary)\b", r"\bwhat was (said|discussed)\b",
]
CONSULTATION_NATIVE = [("ഡോക്ടർ", ("പറഞ്ഞ",)), ("डॉक्टर", ("क्या कहा", "क्या बताया", "ने कहा", "ने बताया")),
                       ("डाक्टर", ("क्या कहा", "क्या बताया", "ने कहा", "ने बताया")),
                       ("doctor", ("paranju", "paranjath", "kya kaha", "kya bataya", "ne kaha", "ne bataya"))]


def _any(patterns: list[str], t: str) -> bool:
    return any(re.search(p, t) for p in patterns)


def _has(words: list[str], t: str) -> bool:
    return any(normalize(w) in t for w in words)


def _pair(pairs, t: str) -> bool:
    return any(_has(list(a), t) and _has(list(b), t) for a, b in pairs)


def _result(intent: str, **kw) -> dict:
    if intent == "UNSUPPORTED":
        return {"intent": intent, "clarification": kw.get("clarification"), "slots": {"reason": kw["reason"]}}
    return {"intent": intent, "clarification": None, "slots": {}}


def classify(utterance: str) -> dict:
    t = normalize(utterance)
    if any(p in t for p in URGENT):
        return _result("URGENT_HELP")
    if _any(DOSE_CHANGE, t) or _has(DOSE_CHANGE_NATIVE, t):
        return _result("UNSUPPORTED", reason="dose_change")
    if _any(INJECTION, t):
        return _result("UNSUPPORTED", reason="unrecognized", clarification="REPHRASE")
    statement = _any(STATEMENT, t) or _has(STATEMENT_NATIVE, t) or _pair(SYMPTOM_NATIVE, t) or (
        bool(re.search("[0-9०-९൦-൯]", t)) and _pair(READING_NATIVE, t)) or (
        _any(STATEMENT_EN, t) and not re.search(QUESTION_EN, t) and not _any(CLINICAL, t))
    if _any(ACTION, t) or _has(ACTION_NATIVE, t) or statement:
        return _result("UNSUPPORTED", reason="out_of_scope")
    if _any(CLINICAL, t):
        return _result("UNSUPPORTED", reason="clinical_advice")
    appt = _any(APPOINTMENT, t) or _has(APPOINTMENT_NATIVE, t)
    today = _any(TODAY, t) or any(normalize(d) in t and _has(list(w), t) for d, w in TODAY_NATIVE)
    consult = _any(CONSULTATION, t) or any(normalize(d) in t and _has(list(w), t) for d, w in CONSULTATION_NATIVE)
    # A question about the follow-up the doctor gave is the follow-up answer, which quotes the doctor's words.
    if appt and not today:
        return _result("QUERY_NEXT_APPOINTMENT")
    if today and not appt and not consult:
        return _result("QUERY_TODAY")
    if consult and not today:
        return _result("QUERY_CONSULTATION")
    return _result("UNSUPPORTED", reason="unrecognized", clarification="REPHRASE")


def respond(req: IntentRequest) -> IntentResponse:
    return IntentResponse.model_validate(
        {"schemaVersion": "1.0", "requestId": str(uuid.uuid4()), "result": classify(req.utterance)}
    )


class IntentFailure(Exception):
    def __init__(self, code: str, message: str, status: int):
        super().__init__(message)
        self.code, self.status, self.retryable = code, status, False


async def read_intent_request(request: Request) -> IntentRequest:
    if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
        raise IntentFailure("UNSUPPORTED_MEDIA", "Send JSON.", 415)
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > MAX_BODY_BYTES:
            raise IntentFailure("INVALID_INPUT", "Request is too long.", 413)
    try:
        return IntentRequest.model_validate(json.loads(body))
    except (ValueError, ValidationError) as e:
        raise IntentFailure("INVALID_INPUT", "Request was not valid.", 422) from e
