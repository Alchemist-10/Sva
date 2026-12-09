"""Deterministic English rules extraction (ADR-004). No model, no network.

Transcript text is untrusted data: the rules only read bounded medication
phrases and return proposals with exact code-point evidence. Nothing here
can verify, apply or store anything. Unclear or conflicting values stay
`ambiguous` and absent values stay `missing`; a value is never inferred.
English rules run whatever the request's locale tag says. Malayalam and Hindi
phrases (and romanized code-mix for the matching locale) come from rules_indic;
all matching runs on a normalized copy with an index map back to the original.
"""

from __future__ import annotations

import datetime as dt
import re
import uuid
from dataclasses import dataclass, field
from typing import Literal

from sva_contracts import ExtractRequest, ExtractResponse, SpeechWarning

from . import rules_followup as fu
from . import rules_indic as ind

MAX_CANDIDATES = 20
NUM = r"[0-9]+(?:\.[0-9]+)?"
# Includes recogniser spellings such as "milli-gram" and "mili gram".
UNIT = r"mill?i[\s-]?grams?|mg|micro[\s-]?grams?|mcg|grams?|g|mill?i[\s-]?lit(?:er|re)s?|ml|units?|iu"
STRENGTH = re.compile(rf"\b({NUM})(?:\s*(?:or|to|-)\s*({NUM}))?\s*({UNIT})\b(?:\s+(?:or|to)\s+({NUM})\s*(?:{UNIT})\b)?", re.I)
# At least 4 letters: shorter words before a strength are recogniser fragments ("met for min 500mg").
NAME_BEFORE = re.compile(r"\b([A-Za-z][A-Za-z-]{3,39})\s+$")
NAMED_MEDICINE = re.compile(
    r"(?:^|[,;])\s*(?:please\s+)?(?:take|start|continue|begin)\s+"
    r"(?:(?:the|your)\s+)?(?:medicine|medication)\s+(?:(?:called|named)\s+)?"
    r"(?P<name>[a-z][a-z-]{3,39})"
    r"(?=\s*(?:[,;.!?।॥]|$)|\s+(?:every|daily|once|twice|before|after|with|at|starting|from)\b)",
    re.I,
)
NON_INSTRUCTION_CONTEXT = re.compile(r"\b(?:if|unless|when|in\s+case|do\s+not|don['’]t|never|avoid|rather\s+than)\b", re.I)
NAME_ONLY_STOP = set(
    "exactly regularly appropriately accordingly medicine medication prescribed correctly tomorrow today tonight yesterday "
    "later earlier again first last next afterwards immediately carefully orally faithfully normally routinely "
    "provided supplied given recommended needed ordered listed before after rest alone always sometimes only".split()
)
WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "half": 0.5, "half a": 0.5}
COUNT = rf"{NUM}|one|two|three|four|half(?:\s+a)?"
DOSE = re.compile(rf"\b(?:({COUNT})\s+(?:or|to|-)\s+)?({COUNT})\s+(tablets?|tabs?|capsules?)\b", re.I)
FREQUENCY = re.compile(
    r"\b(?:(?P<twice_daily>twice\s+(?:a|per)\s+day|twice\s+daily|two\s+times\s+(?:a|per)\s+day)"
    r"|(?P<daily>once\s+(?:a|per)\s+day|once\s+daily|every\s+day|each\s+day|daily)"
    r"|(?P<weekly>once\s+(?:a|per)\s+week|every\s+week|weekly)"
    r"|(?P<unsupported>(?:three|four)\s+times\s+(?:a|per)\s+day|thrice\s+daily|every\s+[0-9]+\s+hours|every\s+other\s+day|as\s+needed))\b",
    re.I,
)
DAYS = {"monday": "mon", "tuesday": "tue", "wednesday": "wed", "thursday": "thu", "friday": "fri", "saturday": "sat", "sunday": "sun"}
WEEKDAY = re.compile(r"\b(?:every\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)|on\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s)\b", re.I)
MEAL = re.compile(r"\b(before|after|with)\s+(breakfast|lunch|dinner|food)\b", re.I)
CLOCK = re.compile(rf"\b(?:at\s+|and\s+(?=[0-9]{{1,2}}(?::[0-9]{{2}})?\s*[ap]\.?\s?m\b))([0-9]{{1,2}})(?::([0-9]{{2}}))?(?![0-9])(?!\s*(?:{UNIT}|tablets?|capsules?)\b)(?:\s*([ap])\.?\s?m\b\.?)?", re.I)
START = re.compile(r"\b(?:starting|from|beginning)\s+(today|tomorrow)\b", re.I)
# Hedges and spoken self-corrections make every value in their sentence unclear.
HEDGE = re.compile(
    r"\b(?:maybe|perhaps|possibly|probably|not\s+sure|might|about|around|approximately|or\s+so|sorry|i\s+mean|no\s+wait|correction)\b",
    re.I,
)
# Text that addresses the app instead of the patient. The rest of the paragraph is not parsed.
INJECTION = re.compile(
    r"\b(?:ignore|disregard|override|jailbreak|instructions?|prompt|system|assistant|developer"
    r"|verif(?:y|ied|ication)|appl(?:y|ied)|mark(?:ed)?\s+(?:it\s+|this\s+|them\s+|all\s+)?as)\b",
    re.I,
)
SENTENCE = re.compile(r".+?(?:[.!?।॥](?=\s|$)|$)", re.S)
STOP = set(
    "a an the of in on at to for with and or but my your his her their our its it this that these those is are was be "
    "take takes taking continue continued start started stop give given use using prescribe prescribed add increase "
    "reduce tablet tablets tab tabs capsule capsules dose doses about around approximately maybe perhaps possibly "
    "probably also then now only just same plus each every per daily once twice weekly one two three four five six "
    "seven eight nine ten hundred thousand half form forms like than more less upto mg mcg g gram grams milligram "
    "milligrams microgram micrograms ml unit units iu"
    .split()
)
FLAGS = ["SPEAKER_UNKNOWN", "AMBIGUOUS_NUMBER", "UNSUPPORTED_SCHEDULE", "MISSING_CRITICAL_FIELD", "CONFLICT", "LOW_TRANSCRIPT_QUALITY"]
NUMERIC = {"strength", "dose", "explicitTimes"}


@dataclass
class Hit:
    seg: int
    start: int
    end: int
    value: object
    unclear: bool = False


@dataclass
class Seg:
    id: str
    speaker: str
    orig: str
    text: str
    at: list[int]


@dataclass
class Anchor:
    seg: int
    start: int
    end: int
    name: Hit | None
    strengths: list[Hit]
    scope: list[tuple[int, int, int]] = field(default_factory=list)


class RulesExtractor:
    name: Literal["rules"] = "rules"
    mode: Literal["local"] = "local"

    def state(self) -> Literal["ready"]:
        return "ready"

    def extract(self, req: ExtractRequest) -> ExtractResponse:
        return extract(req)


def _view(s) -> Seg:
    return Seg(s.id, s.speaker, s.text, *ind.norm(s.text))


def _raw(s: Seg, a: int, b: int) -> str:
    a, b = ind.span(s.orig, s.at, a, b)
    return s.orig[a:b]


def _matches(rxs, text: str, lo: int, hi: int) -> list:
    ms = {}
    for rx, fn in rxs:
        for m in rx.finditer(text, lo, hi):
            ms.setdefault((m.start(), m.end()), (m, fn))
    return [ms[k] for k in sorted(ms)]


def _hedged(text: str, a: int, b: int, P) -> bool:
    return bool(HEDGE.search(text, a, b) or P.hedge.search(text, a, b))


def _sentences(text: str) -> list[tuple[int, int]]:
    return [(m.start(), m.end()) for m in SENTENCE.finditer(text)]


def _sentence_of(sents: list[tuple[int, int]], pos: int) -> tuple[int, int]:
    return next((s for s in sents if s[0] <= pos < s[1]), (pos, pos))


def _non_instruction(text: str, start: int, end: int) -> bool:
    return text[start:end].rstrip().endswith("?") or bool(NON_INSTRUCTION_CONTEXT.search(text, start, end))


def _usable_end(text: str, sents: list[tuple[int, int]], P) -> int:
    return next((a for a, b in sents if INJECTION.search(text, a, b) or P.injection.search(text, a, b)), len(text))


def _unit(u: str, P) -> str:
    if k := ind.unit(u, P):
        return k
    u = re.sub(r"[\s-]", "", u.lower())
    if u.startswith(("mic", "mcg")):
        return "mcg"
    if u == "mg" or (u.startswith("mil") and "gram" in u):
        return "mg"
    if u == "ml" or u.startswith("mil"):
        return "ml"
    return "g" if u.startswith("g") else "unit"


def _number(s: str) -> float:
    return WORDS[" ".join(s.lower().split())] if s[0].isalpha() else float(s)


def _anchors(segs: list[Seg], sents: list[list[tuple[int, int]]], ends: list[int], P) -> list[Anchor]:
    out: list[Anchor] = []
    for i, s in enumerate(segs):
        for m, _ in _matches([(STRENGTH, None), (P.strength, None)], s.text, 0, ends[i]):
            if _non_instruction(s.text, *_sentence_of(sents[i], m.start())):
                continue
            qty = {"value": ind.strength_value(m.group(1), P), "unit": _unit(m.group(3), P), "raw": _raw(s, m.start(), m.end())}
            hit = Hit(i, m.start(), m.end(), qty, bool(m.group(2) or m.group(4)))
            n = NAME_BEFORE.search(s.text, 0, m.start()) or P.name.search(s.text, 0, m.start())
            name = Hit(i, n.start(1), n.end(1), _raw(s, n.start(1), n.end(1))) if n and n.group(1).lower() not in STOP | P.stop else None
            prev = out[-1] if out else None
            same = prev and prev.seg == i and _sentence_of(sents[i], prev.start) == _sentence_of(sents[i], m.start())
            if name is None and same and prev is not None:
                prev.strengths.append(hit)
                continue
            out.append(Anchor(i, name.start if name else m.start(), m.end(), name, [hit]))
    for i, seg in enumerate(segs):
        if seg.speaker == "patient":
            continue
        for lo, hi in sents[i]:
            if hi > ends[i]:
                break
            sentence = seg.text[lo:hi]
            if _non_instruction(seg.text, lo, hi):
                continue
            for match in NAMED_MEDICINE.finditer(sentence):
                start = lo + match.start("name")
                end = lo + match.end("name")
                if match["name"].lower() in STOP | P.stop | NAME_ONLY_STOP:
                    continue
                separator = re.search(r"[,;]", seg.text[end:hi])
                clause_end = end + separator.start() if separator else hi
                if any(anchor.seg == i and lo + match.start() <= anchor.start < clause_end for anchor in out):
                    continue
                name = Hit(i, start, end, _raw(seg, start, end), _hedged(seg.text, lo, hi, P))
                # Keep a name-only proposal within the named instruction's clause.
                out.append(Anchor(i, start, end, name, [], [(i, start, clause_end)]))
    return sorted(out, key=lambda anchor: (anchor.seg, anchor.start))


def _scopes(anchors: list[Anchor], segs: list[Seg], sents: list[list[tuple[int, int]]], ends: list[int]) -> None:
    for k, a in enumerate(anchors):
        if a.scope:
            continue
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
        twin = next(
            (b for b in out if a.name and b.name and isinstance(a.name.value, str) and isinstance(b.name.value, str) and b.name.value.lower() == a.name.value.lower()),
            None,
        )
        if twin:
            twin.strengths += a.strengths
            twin.scope += a.scope
        else:
            out.append(a)
    return out


def _find(rxs, a: Anchor, segs, sents, P) -> list[Hit]:
    hits = []
    for i, lo, hi in a.scope:
        for m, value in _matches(rxs, segs[i].text, lo, hi):
            sa, sb = _sentence_of(sents[i], m.start())
            if _non_instruction(segs[i].text, sa, sb):
                continue
            v, unclear = value(m)
            if isinstance(v, dict) and "raw" in v:
                v["raw"] = _raw(segs[i], m.start(), m.end())
            hedged = _hedged(segs[i].text, sa, sb, P)
            hits.append(Hit(i, m.start(), m.end(), v, unclear or hedged))
    return hits


def _dose(m: re.Match):
    return {"value": _number(m.group(2)), "unit": "capsule" if m.group(3).lower().startswith("cap") else "tablet", "raw": m.group(0)}, bool(m.group(1))


def _frequency(m: re.Match):
    kind = m.lastgroup
    return (None, True) if kind == "unsupported" else (kind, False)


def _weekday(m: re.Match):
    return DAYS[(m.group(1) or m.group(2)).lower()], False


def _meal(m: re.Match):
    return {"relation": m.group(1).lower(), "meal": m.group(2).lower()}, False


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
    a, b = ind.span(segs[i].orig, segs[i].at, a, b)
    return {"segmentId": segs[i].id, "revision": rev, "startChar": a, "endChar": b, "quote": segs[i].orig[a:b]}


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


def _start_ind(req: ExtractRequest, P):
    base = dt.date.fromisoformat(req.sessionLocalDate)
    return lambda m: ((base + dt.timedelta(days=ind.start_offset(P, m.group("d")))).isoformat(), False)


def _candidate(a: Anchor, req: ExtractRequest, segs: list[Seg], sents, P, fus=()) -> tuple[dict, list[tuple[str, str]]]:
    rev = req.revision
    flags: set[str] = set()
    notes: list[tuple[str, str]] = []
    fields: dict[str, dict] = {}
    fields["name"], _ = _field([a.name] if a.name else [], segs, rev)
    found = {
        "strength": a.strengths,
        "dose": _find([(DOSE, _dose)] + [(rx, ind.dose_value(P)) for rx in P.dose], a, segs, sents, P),
        "frequency": _find([(FREQUENCY, _frequency), (P.frequency, _frequency)], a, segs, sents, P),
        "weekday": _find([(WEEKDAY, _weekday), (P.weekday, ind.weekday_value(P))], a, segs, sents, P),
        "mealTiming": _find([(MEAL, _meal), (P.meal, ind.meal_value)], a, segs, sents, P),
        "explicitTimes": _find([(CLOCK, _clock), (P.clock, ind.clock_value(P))], a, segs, sents, P),
        "startDate": _find([(START, _start(req)), (P.start, _start_ind(req, P))], a, segs, sents, P),
    }
    # A day, time or date in a follow-up sentence belongs to the follow-up, not the medicine.
    for k in ("weekday", "explicitTimes", "startDate"):
        found[k] = [h for h in found[k] if not any(i == h.seg and lo <= h.start < hi for i, lo, hi in fus)]
    for h in a.strengths:
        sa, sb = _sentence_of(sents[h.seg], h.start)
        h.unclear = h.unclear or _hedged(segs[h.seg].text, sa, sb, P)
    if found["weekday"]:
        found["frequency"] += [Hit(h.seg, h.start, h.end, "weekly") for h in found["weekday"]]
        found["frequency"].sort(key=lambda h: (h.seg, h.start))
    if any(m.lastgroup == "unsupported" for rx in (FREQUENCY, P.frequency) for i, lo, hi in a.scope for m in rx.finditer(segs[i].text, lo, hi)):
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


def _outer(hits: list[Hit]) -> list[Hit]:
    out: list[Hit] = []
    for h in sorted(hits, key=lambda h: (h.seg, h.start, -h.end)):
        if not out or out[-1].seg != h.seg or h.start >= out[-1].end:
            out.append(h)
    return out


def _follow_sentences(segs: list[Seg], sents, ends: list[int], P, F) -> list[tuple[int, int, int]]:
    # Keep English visit instructions apart from explicitly introduced
    # clauses while retaining times and places listed after a comma.
    med = [STRENGTH, P.strength, DOSE, *P.dose, FREQUENCY, P.frequency, MEAL, P.meal]
    out = []
    for i, s in enumerate(segs):
        for a, b in sents[i]:
            b = min(b, ends[i])
            if a >= b or s.text[a:b].rstrip().endswith("?"):
                continue
            boundaries = list(fu.CLAUSE_EN.finditer(s.text, a, b)) if fu.CUE_EN.search(s.text, a, b) else []
            lows = [a, *(match.end() for match in boundaries)]
            highs = [*(match.start() for match in boundaries), b]
            for lo, hi in zip(lows, highs, strict=True):
                has_cue = fu.CUE_EN.search(s.text, lo, hi) or F.cue.search(s.text, lo, hi)
                if has_cue and not fu.NO_FOLLOW_UP_EN.search(s.text[lo:hi]) and not any(rx.search(s.text, lo, hi) for rx in med):
                    out.append((i, lo, hi))
    return out


def _places(segs: list[Seg], fus, F) -> list[Hit]:
    out = []
    for i, a, b in fus:
        t = segs[i].text
        for rx in F.place:
            for m in rx.finditer(t, a, b):
                lo = m.start("v")
                w = m.groupdict().get("w")
                if w and ind._n(w) in F.place_stop:
                    lo = m.end("w")
                    while t[lo].isspace():
                        lo += 1
                out.append(Hit(i, lo, m.end("v"), _raw(segs[i], lo, m.end("v"))))
    return _outer(out)


def _follow_up(req: ExtractRequest, segs: list[Seg], fus, P, F) -> tuple[dict | None, list[tuple[str, str]]]:
    base = dt.date.fromisoformat(req.sessionLocalDate)

    def hits(rxs) -> list[Hit]:
        out = []
        for i, a, b in fus:
            for m, value in _matches(rxs, segs[i].text, a, b):
                v, unclear = value(m)
                out.append(Hit(i, m.start(), m.end(), v, unclear or _hedged(segs[i].text, a, b, P)))
        return _outer(out)

    dates = hits([(rx, fu.relative(base, F)) for rx in F.relative] + [(rx, fu.vague) for rx in F.vague]
                 + [(rx, fu.weekday(base, F)) for rx in F.weekday] + [(rx, fu.absolute(base, F)) for rx in F.absolute])
    if not dates:
        return None, []
    found = {"date": dates, "time": hits([(CLOCK, _clock), (P.clock, ind.clock_value(P))]), "facility": _places(segs, fus, F)}
    fields, notes = {}, []
    for k, hs in found.items():
        fields[k], unclear = _field(hs, segs, req.revision)
        if unclear:
            notes.append(("AMBIGUOUS_VALUE", fields[k]["evidence"]["segmentId"]))
    used = {f["evidence"]["segmentId"] for f in fields.values() if f["evidence"]}
    flags = ["SPEAKER_UNKNOWN"] if any(s.speaker == "unknown" for s in segs if s.id in used) else []
    return {"id": str(uuid.uuid4()), "kind": "follow_up", "uncertainty": flags, **fields}, notes


def extract(req: ExtractRequest) -> ExtractResponse:
    P = ind.patterns(req.locale, UNIT)
    F = fu.patterns(req.locale)
    segs = [_view(s) for s in req.segments]
    sents = [_sentences(s.text) for s in segs]
    ends = [_usable_end(s.text, sents[i], P) for i, s in enumerate(segs)]
    warnings = [{"code": "UNSUPPORTED_PHRASE", "segmentId": s.id} for i, s in enumerate(segs) if ends[i] < len(s.text)]
    anchors = _anchors(segs, sents, ends, P)
    _scopes(anchors, segs, sents, ends)
    fus = _follow_sentences(segs, sents, ends, P, F)
    candidates = []
    for a in _merge_same_name(anchors)[:MAX_CANDIDATES]:
        c, notes = _candidate(a, req, segs, sents, P, fus)
        candidates.append(c)
        warnings += [{"code": code, "segmentId": sid} for code, sid in notes]
    c, notes = _follow_up(req, segs, fus, P, F)
    if c and len(candidates) < MAX_CANDIDATES:
        candidates.append(c)
        warnings += [{"code": code, "segmentId": sid} for code, sid in notes]
    unique = list({(w["code"], w["segmentId"]): w for w in warnings}.values())
    return ExtractResponse.model_validate(
        {"schemaVersion": "1.0", "requestId": str(uuid.uuid4()), "revision": req.revision, "mode": "rules",
         "candidates": candidates, "warnings": [SpeechWarning.model_validate(w) for w in unique]}
    )
