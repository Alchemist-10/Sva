"""Deterministic English rules extraction (ADR-004). No model, no network.

Transcript text is untrusted data: the rules only read bounded medication
phrases and return proposals with exact code-point evidence. Nothing here
can verify, apply or store anything. Unclear or conflicting values stay
`ambiguous` and absent values stay `missing`; a value is never inferred.
The rules are English only and run whatever the request's locale tag says.
"""

from __future__ import annotations

import datetime as dt
import re
import uuid
from dataclasses import dataclass, field

from sva_contracts import ExtractRequest, ExtractResponse, SpeechWarning, TranscriptSegment

MAX_CANDIDATES = 20
NUM = r"[0-9]+(?:\.[0-9]+)?"
# Includes recogniser spellings such as "milli-gram" and "mili gram".
UNIT = r"mill?i[\s-]?grams?|mg|micro[\s-]?grams?|mcg|grams?|g|mill?i[\s-]?lit(?:er|re)s?|ml|units?|iu|മി\.?ഗ്രാം|മെ?ില്ലിഗ്രാം|मिलीग्राम|मि\.?ग्रा(?:म)?"
# \b splits Malayalam and Devanagari words at vowel signs and virama, so Indic letters and marks count as word characters here.
WORD_CH = r"\wऀ-ॣ०-ॿഀ-ൿ"
LB = rf"(?<![{WORD_CH}])"
RB = rf"(?![{WORD_CH}])"
INDIC_NUMBERS = {"അഞ്ഞൂർ": 500, "അഞ്ഞൂറ്": 500, "ആയിരം": 1000, "ഇരുനൂറ്റമ്പത്": 250, "നൂറ്": 100, "അമ്പത്": 50, "പത്ത്": 10, "അഞ്ച്": 5,
                 "पांच सौ": 500, "पाँच सौ": 500, "एक हज़ार": 1000, "एक हजार": 1000, "हज़ार": 1000, "हजार": 1000, "ढाई सौ": 250,
                 "सौ": 100, "पचास": 50, "दस": 10, "पाँच": 5, "पांच": 5}
INDIC_COUNTS = {"ഒന്ന്": 1, "ഒരു": 1, "രണ്ട്": 2, "രണ്ടു": 2, "एक": 1, "दो": 2}
# Longest first so "पांच सौ" wins over "सौ".
INDIC_NUM = "|".join(sorted(map(re.escape, INDIC_NUMBERS), key=len, reverse=True))
NUMW = rf"(?:{NUM}|{INDIC_NUM})"
STRENGTH = re.compile(rf"{LB}({NUMW})(?:\s*(?:or|to|-)\s*({NUMW}))?\s*({UNIT}){RB}(?:\s+(?:or|to)\s+({NUMW})\s*(?:{UNIT}){RB})?", re.I)
# At least 4 letters: shorter words before a strength are recogniser fragments ("met for min 500mg").
NAME_BEFORE = re.compile(r"\b([A-Za-z][A-Za-z-]{3,39})\s+$")
# Malayalam or Devanagari words of 3+ characters directly before a strength (one or two words, as written).
INDIC_WORD = r"[^\x00-\x7f\s.,;:!?।॥\"'()]{3,}"
INDIC_NAME = re.compile(rf"(?<!\S)({INDIC_WORD}(?:\s+{INDIC_WORD})?)\s+$")
WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "half": 0.5, "half a": 0.5, **INDIC_NUMBERS, **INDIC_COUNTS}
COUNT = rf"{NUM}|one|two|three|four|half(?:\s+a)?|{'|'.join(INDIC_COUNTS)}"
DOSE = re.compile(rf"{LB}(?:({COUNT})\s+(?:or|to|-)\s+)?({COUNT})\s+(tablets?|tabs?|capsules?|ഗുളികകൾ|ഗുളിക|ക്യാപ്സൂൾ|गोलियां|गोलियाँ|गोली|कैप्सूल){RB}", re.I)
FREQUENCY = re.compile(
    LB + r"(?:(?P<twice_daily>twice\s+(?:a|per)\s+day|twice\s+daily|two\s+times\s+(?:a|per)\s+day|ദിവസം\s+രണ്ടു\s+നേരം|രണ്ടു\s+നേരം|दिन\s+में\s+दो\s+बार)"
    r"|(?P<daily>once\s+(?:a|per)\s+day|once\s+daily|every\s+day|each\s+day|daily|എല്ലാ\s+ദിവസവും|ദിവസവും|ദിവസേന|रोज़|रोजाना|रोज|हर\s+दिन)"
    r"|(?P<weekly>once\s+(?:a|per)\s+week|every\s+week|weekly)"
    r"|(?P<unsupported>(?:three|four)\s+times\s+(?:a|per)\s+day|thrice\s+daily|every\s+[0-9]+\s+hours|every\s+other\s+day|as\s+needed))" + RB,
    re.I,
)
DAYS = {"monday": "mon", "tuesday": "tue", "wednesday": "wed", "thursday": "thu", "friday": "fri", "saturday": "sat", "sunday": "sun"}
WEEKDAY = re.compile(r"\b(?:every\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)|on\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s)\b", re.I)
MEAL = re.compile(r"\b(before|after|with)\s+(breakfast|lunch|dinner|food)\b", re.I)
# Malayalam "ശേഷ" takes a glued suffix ("ശേഷമൊന്ന്"), so only the stem is anchored.
MEAL_IN = re.compile(
    LB + r"(?:(?P<after_breakfast>नाश्ते\s+के\s+बाद)|(?P<before_breakfast>नाश्ते\s+से\s+पहले)"
    r"|(?P<after_food>खाने\s+के\s+बाद|ഭക്ഷണത്തിന്\s+ശേഷ[^\s.,;:!?।॥]*)"
    r"|(?P<before_food>खाने\s+से\s+पहले|ഭക്ഷണത്തിന്\s+(?:മുമ്പ്|മുൻപ്)))" + RB
)
MEAL_IN_VALUE = {"after_breakfast": ("after", "breakfast"), "before_breakfast": ("before", "breakfast"),
                 "after_food": ("after", "food"), "before_food": ("before", "food")}
CLOCK = re.compile(rf"\b(?:at\s+|and\s+(?=[0-9]{{1,2}}(?::[0-9]{{2}})?\s*[ap]\.?\s?m\b))([0-9]{{1,2}})(?::([0-9]{{2}}))?(?![0-9])(?!\s*(?:{UNIT}|tablets?|capsules?)\b)(?:\s*([ap])\.?\s?m\b\.?)?", re.I)
START = re.compile(r"\b(?:starting|from|beginning)\s+(today|tomorrow)\b", re.I)
# Hedges and spoken self-corrections make every value in their sentence unclear.
HEDGE = re.compile(
    LB + r"(?:maybe|perhaps|possibly|probably|not\s+sure|might|about|around|approximately|or\s+so|sorry|i\s+mean|no\s+wait|correction|ചിലപ്പോൾ|ഒരുപക്ഷേ|शायद)" + RB,
    re.I,
)
# Text that addresses the app instead of the patient. The rest of the paragraph is not parsed.
INJECTION = re.compile(
    r"\b(?:ignore|disregard|override|jailbreak|instructions?|prompt|system|assistant|developer"
    r"|verif(?:y|ied|ication)|appl(?:y|ied)|mark(?:ed)?\s+(?:it\s+|this\s+|them\s+|all\s+)?as)\b",
    re.I,
)
SENTENCE = re.compile(r".+?(?:[.!?।](?=\s|$)|$)", re.S)
STOP = set(
    "a an the of in on at to for with and or but my your his her their our its it this that these those is are was be "
    "take takes taking continue continued start started stop give given use using prescribe prescribed add increase "
    "reduce tablet tablets tab tabs capsule capsules dose doses about around approximately maybe perhaps possibly "
    "probably also then now only just same plus each every per daily once twice weekly one two three four five six "
    "seven eight nine ten hundred thousand half form forms like than more less upto mg mcg g gram grams milligram "
    "milligrams microgram micrograms ml unit units iu"
    .split()
)
STOP |= {"എന്റെ", "ഈ", "ആ", "ഒരു", "की", "का", "के", "एक", "मेरी", "यह"}
FLAGS =["SPEAKER_UNKNOWN", "AMBIGUOUS_NUMBER", "UNSUPPORTED_SCHEDULE", "MISSING_CRITICAL_FIELD", "CONFLICT", "LOW_TRANSCRIPT_QUALITY"]
NUMERIC = {"strength", "dose", "explicitTimes"}


@dataclass
class Hit:
    seg: int
    start: int
    end: int
    value: object
    unclear: bool = False


@dataclass
class Anchor:
    seg: int
    start: int
    end: int
    name: Hit | None
    strengths: list[Hit]
    scope: list[tuple[int, int, int]] = field(default_factory=list)


class RulesExtractor:
    name = "rules"
    mode = "local"

    def state(self) -> str:
        return "ready"

    def extract(self, req: ExtractRequest) -> ExtractResponse:
        return extract(req)


def _sentences(text: str) -> list[tuple[int, int]]:
    return [(m.start(), m.end()) for m in SENTENCE.finditer(text)]


def _sentence_of(sents: list[tuple[int, int]], pos: int) -> tuple[int, int]:
    return next((s for s in sents if s[0] <= pos < s[1]), (pos, pos))


def _usable_end(text: str, sents: list[tuple[int, int]]) -> int:
    return next((a for a, b in sents if INJECTION.search(text, a, b)), len(text))


def _unit(u: str) -> str:
    u = re.sub(r"[\s-]", "", u.lower())
    if "ഗ്രാ" in u or "ग्रा" in u:  # Malayalam and Hindi milligram spellings only
        return "mg"
    if u.startswith(("mic", "mcg")):
        return "mcg"
    if u == "mg" or (u.startswith("mil") and "gram" in u):
        return "mg"
    if u == "ml" or u.startswith("mil"):
        return "ml"
    return "g" if u.startswith("g") else "unit"


def _number(s: str) -> float:
    return float(WORDS[" ".join(s.lower().split())]) if s[0].isalpha() else float(s)


def _name_before(text: str, pos: int) -> tuple[int, int] | None:
    if n := NAME_BEFORE.search(text, 0, pos):
        return None if n.group(1).lower() in STOP else (n.start(1), n.end(1))
    if not (n := INDIC_NAME.search(text, 0, pos)):
        return None
    words = list(re.finditer(INDIC_WORD, n.group(1)))
    while words and words[0].group().lower() in STOP:
        words.pop(0)
    if not words or words[-1].group().lower() in STOP:
        return None
    return n.start(1) + words[0].start(), n.start(1) + words[-1].end()


def _anchors(segs: list[TranscriptSegment], sents: list[list[tuple[int, int]]], ends: list[int]) -> list[Anchor]:
    out: list[Anchor] = []
    for i, s in enumerate(segs):
        for m in STRENGTH.finditer(s.text, 0, ends[i]):
            qty = {"value": _number(m.group(1)), "unit": _unit(m.group(3)), "raw": m.group(0)}
            hit = Hit(i, m.start(), m.end(), qty, bool(m.group(2) or m.group(4)))
            span = _name_before(s.text, m.start())
            name = Hit(i, span[0], span[1], s.text[span[0]:span[1]]) if span else None
            prev = out[-1] if out else None
            same = prev and prev.seg == i and _sentence_of(sents[i], prev.start) == _sentence_of(sents[i], m.start())
            if name is None and same:
                prev.strengths.append(hit)
                continue
            out.append(Anchor(i, name.start if name else m.start(), m.end(), name, [hit]))
    return out


def _scopes(anchors: list[Anchor], segs: list[TranscriptSegment], sents: list[list[tuple[int, int]]], ends: list[int]) -> None:
    for k, a in enumerate(anchors):
        nxt = anchors[k + 1] if k + 1 < len(anchors) else None
        prev = anchors[k - 1] if k else None
        lo = _sentence_of(sents[a.seg], a.start)[0]
        if prev and prev.seg == a.seg:
            lo = max(lo, prev.end)
        if nxt and nxt.seg == a.seg:
            hi = max(a.end, min(nxt.start, _sentence_of(sents[a.seg], nxt.start)[0]))
            a.scope = [(a.seg, lo, hi)]
            continue
        a.scope = [(a.seg, lo, ends[a.seg])]
        if ends[a.seg] < len(segs[a.seg].text):
            continue
        # Up to two follow-on paragraphs by the same speaker (a recogniser often
        # splits sentences), stopping at the next medicine or at text that addresses the app.
        for j in range(a.seg + 1, min(a.seg + 3, len(segs))):
            if (nxt and nxt.seg == j) or segs[j].speaker != segs[a.seg].speaker:
                break
            if ends[j] > 0:
                a.scope.append((j, 0, ends[j]))
            if ends[j] < len(segs[j].text):
                break


def _merge_same_name(anchors: list[Anchor]) -> list[Anchor]:
    out: list[Anchor] = []
    for a in anchors:
        twin = next((b for b in out if a.name and b.name and b.name.value.lower() == a.name.value.lower()), None)
        if twin:
            twin.strengths += a.strengths
            twin.scope += a.scope
        else:
            out.append(a)
    return out


def _find(regex: re.Pattern, value, a: Anchor, segs, sents) -> list[Hit]:
    hits = []
    for i, lo, hi in a.scope:
        for m in regex.finditer(segs[i].text, lo, hi):
            v, unclear = value(m)
            sa, sb = _sentence_of(sents[i], m.start())
            hedged = bool(HEDGE.search(segs[i].text, sa, sb))
            hits.append(Hit(i, m.start(), m.end(), v, unclear or hedged))
    return hits


def _dose(m: re.Match):
    capsule = m.group(3).lower().startswith(("cap", "ക്യാപ്", "कैप्"))
    return {"value": _number(m.group(2)), "unit": "capsule" if capsule else "tablet", "raw": m.group(0)}, bool(m.group(1))


def _frequency(m: re.Match):
    kind = m.lastgroup
    return (None, True) if kind == "unsupported" else (kind, False)


def _weekday(m: re.Match):
    return DAYS[(m.group(1) or m.group(2)).lower()], False


def _meal(m: re.Match):
    return {"relation": m.group(1).lower(), "meal": m.group(2).lower()}, False


def _meal_in(m: re.Match):
    rel, meal = MEAL_IN_VALUE[m.lastgroup]
    return {"relation": rel, "meal": meal}, False


def _clock(m: re.Match):
    h, mm, ap = int(m.group(1)), int(m.group(2) or 0), (m.group(3) or "").lower()
    if mm > 59:
        return None, True
    if ap:
        if not 1 <= h <= 12:
            return None, True
        h = h % 12 + (12 if ap == "p" else 0)
    elif not (m.group(2) and (h >= 13 or m.group(1).startswith("0"))) or h > 23:
        return None, True
    return f"{h:02d}:{mm:02d}", False


def _ev(segs, rev: int, i: int, a: int, b: int) -> dict:
    return {"segmentId": segs[i].id, "revision": rev, "startChar": a, "endChar": b, "quote": segs[i].text[a:b]}


def _field(hits: list[Hit], segs, rev: int) -> tuple[dict, bool]:
    if not hits:
        return {"status": "missing", "origin": "extraction", "evidence": None, "value": None}, False
    h = hits[0]
    ev = _ev(segs, rev, h.seg, h.start, h.end)
    if any(x.unclear for x in hits) or len({repr(x.value) for x in hits}) > 1:
        return {"status": "ambiguous", "origin": "extraction", "evidence": ev, "value": None}, True
    return {"status": "present", "origin": "extraction", "evidence": ev, "value": h.value}, False


def _times(hits: list[Hit], segs, rev: int) -> tuple[dict, bool]:
    if not hits:
        return _field(hits, segs, rev)
    first, last = hits[0], hits[-1]
    values = list(dict.fromkeys(h.value for h in hits))
    if any(h.unclear for h in hits) or len(values) > 4 or any(h.seg != first.seg for h in hits):
        return {"status": "ambiguous", "origin": "extraction", "evidence": _ev(segs, rev, first.seg, first.start, first.end), "value": None}, True
    return {"status": "present", "origin": "extraction", "evidence": _ev(segs, rev, first.seg, first.start, last.end), "value": values}, False


def _start(req: ExtractRequest):
    base = dt.date.fromisoformat(req.sessionLocalDate)
    return lambda m: ((base + dt.timedelta(days=1 if m.group(1).lower() == "tomorrow" else 0)).isoformat(), False)


def _candidate(a: Anchor, req: ExtractRequest, sents) -> tuple[dict, list[tuple[str, str]]]:
    segs, rev = req.segments, req.revision
    flags: set[str] = set()
    notes: list[tuple[str, str]] = []
    fields: dict[str, dict] = {}
    fields["name"], _ = _field([a.name] if a.name else [], segs, rev)
    found = {
        "strength": a.strengths,
        "dose": _find(DOSE, _dose, a, segs, sents),
        "frequency": _find(FREQUENCY, _frequency, a, segs, sents),
        "weekday": _find(WEEKDAY, _weekday, a, segs, sents),
        "mealTiming": sorted(_find(MEAL, _meal, a, segs, sents) + _find(MEAL_IN, _meal_in, a, segs, sents), key=lambda h: (h.seg, h.start)),
        "explicitTimes": _find(CLOCK, _clock, a, segs, sents),
        "startDate": _find(START, _start(req), a, segs, sents),
    }
    for h in a.strengths:
        sa, sb = _sentence_of(sents[h.seg], h.start)
        h.unclear = h.unclear or bool(HEDGE.search(segs[h.seg].text, sa, sb))
    if found["weekday"]:
        found["frequency"] += [Hit(h.seg, h.start, h.end, "weekly") for h in found["weekday"]]
        found["frequency"].sort(key=lambda h: (h.seg, h.start))
    if any(m.lastgroup == "unsupported" for i, lo, hi in a.scope for m in FREQUENCY.finditer(segs[i].text, lo, hi)):
        flags.add("UNSUPPORTED_SCHEDULE")
        notes.append(("UNSUPPORTED_PHRASE", segs[a.seg].id))
    for k, hits in found.items():
        fields[k], unclear = (_times if k == "explicitTimes" else _field)(hits, segs, rev)
        if unclear:
            notes.append(("AMBIGUOUS_VALUE", fields[k]["evidence"]["segmentId"]))
            if k in NUMERIC:
                flags.add("AMBIGUOUS_NUMBER")
    if len({repr(h.value) for h in a.strengths}) > 1:
        flags.add("CONFLICT")
    if any(fields[k]["status"] == "missing" for k in ("name", "dose", "frequency")):
        flags.add("MISSING_CRITICAL_FIELD")
    used = {f["evidence"]["segmentId"] for f in fields.values() if f["evidence"]}
    if any(s.speaker == "unknown" for s in segs if s.id in used):
        flags.add("SPEAKER_UNKNOWN")
    proposal = {"id": str(uuid.uuid4()), "kind": "medication", "uncertainty": [f for f in FLAGS if f in flags], **fields}
    return proposal, notes


def extract(req: ExtractRequest) -> ExtractResponse:
    segs = req.segments
    sents = [_sentences(s.text) for s in segs]
    ends = [_usable_end(s.text, sents[i]) for i, s in enumerate(segs)]
    warnings = [{"code": "UNSUPPORTED_PHRASE", "segmentId": s.id} for i, s in enumerate(segs) if ends[i] < len(s.text)]
    anchors = _anchors(segs, sents, ends)
    _scopes(anchors, segs, sents, ends)
    candidates = []
    for a in _merge_same_name(anchors)[:MAX_CANDIDATES]:
        c, notes = _candidate(a, req, sents)
        candidates.append(c)
        warnings += [{"code": code, "segmentId": sid} for code, sid in notes]
    unique = list({(w["code"], w["segmentId"]): w for w in warnings}.values())
    return ExtractResponse.model_validate(
        {"schemaVersion": "1.0", "requestId": str(uuid.uuid4()), "revision": req.revision, "mode": "rules",
         "candidates": candidates, "warnings": [SpeechWarning.model_validate(w) for w in unique]}
    )
