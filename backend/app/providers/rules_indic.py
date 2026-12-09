"""Malayalam and Hindi phrases for the rules extractor (#32). No model, no drug list.

Matching runs on a normalized copy of each segment (Indic digits to ASCII, atomic
chillu and old ZWJ chillu to one form, ZWJ/ZWNJ and nukta dropped, NFD inside the
Malayalam and Devanagari blocks). `norm` keeps an index map back to the original
text, so evidence is always cut from the original at exact code-point offsets.
Native-script phrases apply to every transcript. Romanized Hindi applies only to
hi-IN and romanized Malayalam only to ml-IN, so English words are not misread.
Phrase wording is pending fluent review (docs/extract-ml-hi.md).
"""

from __future__ import annotations

import re
import unicodedata
from functools import cache
from types import SimpleNamespace

IND = "ऀ-ॣ०-ॿഀ-ൿ"
L = rf"(?<![\w{IND}])"
R = rf"(?![\w{IND}])"
NUM = r"[0-9]+(?:\.[0-9]+)?"
DROP = {"‌", "‍", "़"}
CHILLU = {"ൺ": "ണ്", "ൻ": "ന്", "ർ": "ര്",
          "ൽ": "ല്", "ൾ": "ള്", "ൿ": "ക്"}


def _char(ch: str) -> str:
    o = ord(ch)
    if 0x0966 <= o <= 0x096F or 0x0D66 <= o <= 0x0D6F:
        return str(unicodedata.digit(ch))
    if ch in CHILLU:
        return CHILLU[ch]
    if ch == "ँ":
        return "ं"
    if 0x0900 <= o <= 0x097F or 0x0D00 <= o <= 0x0D7F or ch in DROP:
        return "".join(c for c in unicodedata.normalize("NFD", ch) if c not in DROP)
    return ch


def norm(text: str) -> tuple[str, list[int]]:
    out, at = [], []
    for i, ch in enumerate(text):
        s = _char(ch)
        out.append(s)
        at += [i] * len(s)
    return "".join(out), at


def span(text: str, at: list[int], a: int, b: int) -> tuple[int, int]:
    s, e = at[a], at[b - 1] + 1
    while e < len(text) and text[e] in DROP:
        e += 1
    return s, e


def _n(w: str) -> str:
    return norm(w)[0].lower()


def alt(words) -> str:
    keys = sorted({_n(w) for w in words}, key=len, reverse=True)
    return "|".join(r"\s+".join(re.escape(p) for p in k.split()) for k in keys)


# Each entry: native script (all locales), romanized Hindi (hi-IN), romanized Malayalam (ml-IN).
UNITS = {
    "mg": (["മില്ലിഗ്രാം", "മെില്ലിഗ്രാം", "മി.ഗ്രാം", "मिलीग्राम", "मिलिग्राम", "मि.ग्रा.", "मि.ग्रा"], [], []),
    "mcg": (["മൈക്രോഗ്രാം", "माइक्रोग्राम"], [], []),
    "g": (["ഗ്രാം", "ग्राम"], [], []),
    "ml": (["മില്ലിലിറ്റർ", "മി.ലി.", "മി.ലി", "मिलीलीटर", "मि.ली.", "मि.ली"], [], []),
}
# Spelled strengths, as local STT writes them ("അഞ്ഞൂർ മില്ലിഗ്രാം", "पांच सौ मिलीग्राम"); only read before a unit.
STRENGTH_WORDS = {
    5: (["അഞ്ച്", "पांच"], [], []), 10: (["പത്ത്", "दस"], [], []), 20: (["ഇരുപത്", "बीस"], [], []),
    25: (["ഇരുപത്തഞ്ച്", "ഇരുപത്തിയഞ്ച്", "पच्चीस"], [], []), 40: (["നാൽപത്", "നാല്പത്", "चालीस"], [], []),
    50: (["അമ്പത്", "पचास"], [], []), 100: (["നൂറ്", "സൗ", "सौ", "एक सौ"], [], []),
    250: (["ഇരുനൂറ്റമ്പത്", "ഇരുനൂറ്റി അമ്പത്", "ढाई सौ", "दो सौ पचास"], [], []),
    500: (["അഞ്ഞൂറ്", "അഞ്ഞൂർ", "पांच सौ"], [], []), 1000: (["ആയിരം", "हजार", "एक हजार"], [], []),
}
COUNTS = {
    1: (["ഒന്ന്", "ഒരു", "एक"], ["ek"], ["onnu", "oru"]),
    2: (["രണ്ട്", "രണ്ടു", "दो"], ["do"], ["randu", "rendu"]),
    3: (["മൂന്ന്", "तीन"], ["teen"], ["moonnu", "munnu"]),
}
# Malayalam "one-or two-or" forms: always a choice, never a value.
EITHER = {1: (["ഒന്നോ"], [], ["onno"]), 2: (["രണ്ടോ"], [], ["rando"]), 3: (["മൂന്നോ"], [], ["moonno"])}
TABLET = (["ഗുളിക", "ഗുളികകൾ", "गोली", "गोलियाँ", "गोलियां", "टैबलेट", "टेबलेट", "tablet", "tablets", "tab", "tabs"], ["goli", "goliyan"], ["gulika", "gulikakal"])
CAPSULE = (["ക്യാപ്സ്യൂൾ", "कैप्सूल", "capsule", "capsules"], [], [])
SEP = (["या", "अथवा", "से", "അല്ലെങ്കിൽ", "മുതൽ", "or", "to"], ["ya", "se"], ["allenkil", "muthal"])
UPTO = (["വരെ", "तक"], ["tak"], ["vare"])
MANY = (["മൂന്ന്", "നാല്", "तीन", "चार"], ["teen", "char"], ["moonnu", "munnu", "naalu"])
TIMES = (["बार", "നേരം", "തവണ"], ["baar", "bar"], ["neram", "thavana"])
DAY = (["दिन में", "ദിവസം"], ["din mein", "din me"], ["divasam"])
DAILY = (["എല്ലാ ദിവസവും", "ദിവസവും", "ദിവസേന", "रोज़", "रोज़ाना", "हर दिन", "प्रतिदिन",
          "दिन में एक बार", "ദിവസം ഒരു നേരം", "ദിവസവും ഒരു നേരം"],
         ["roz", "roj", "rozana", "har din", "din mein ek baar", "din me ek baar"],
         ["divasavum", "ella divasavum", "divasena", "divasam oru neram", "divasavum oru neram"])
WEEKLY = (["ആഴ്ചയിൽ ഒരിക്കൽ", "ആഴ്ചയിൽ ഒരു തവണ", "എല്ലാ ആഴ്ചയും", "हर हफ़्ते", "हफ़्ते में एक बार", "हर सप्ताह", "सप्ताह में एक बार"],
          ["har hafte", "hafte mein ek baar", "hafte me ek baar"], ["aazhchayil orikkal", "ella aazhchayum"])
OTHER_SCHEDULE = (["ज़रूरत पड़ने पर", "ज़रूरत हो तो", "एक दिन छोड़कर", "ആവശ്യമുള്ളപ്പോൾ", "ആവശ്യമെങ്കിൽ", "ഒന്നിടവിട്ട ദിവസം", "ഒന്നിടവിട്ട ദിവസങ്ങളിൽ"],
                  ["zaroorat padne par", "ek din chhod kar", "ek din chhodkar"], ["aavashyamullappol"])
WEEKDAYS = {"mon": (["തിങ്കളാഴ്ച", "सोमवार"], ["somvar", "somvaar"], ["thinkalazhcha", "thinkalaazhcha"]),
            "tue": (["ചൊവ്വാഴ്ച", "मंगलवार"], ["mangalvar", "mangalvaar"], ["chovvazhcha"]),
            "wed": (["ബുധനാഴ്ച", "बुधवार"], ["budhvar", "budhvaar"], ["budhanazhcha"]),
            "thu": (["വ്യാഴാഴ്ച", "गुरुवार", "बृहस्पतिवार"], ["guruvar", "guruvaar"], ["vyazhazhcha"]),
            "fri": (["വെള്ളിയാഴ്ച", "शुक्रवार"], ["shukravar", "shukravaar"], ["velliyazhcha"]),
            "sat": (["ശനിയാഴ്ച", "शनिवार"], ["shanivar", "shanivaar"], ["shaniyazhcha"]),
            "sun": (["ഞായറാഴ്ച", "रविवार", "इतवार"], ["ravivar", "ravivaar", "itvar"], ["njayarazhcha"])}
# Medication weekday (#72): "എല്ലാ തിങ്കളാഴ്ചയും", "തിങ്കളാഴ്ചകളിൽ", "हर सोमवार (को)".
EVERY = (["എല്ലാ", "हर"], ["har"], ["ella"])
DAYPARTS = {"morning": (["രാവിലെ", "सुबह"], ["subah", "subha"], ["raavile", "ravile"]),
            "noon": (["ഉച്ചയ്ക്ക്", "ഉച്ചക്ക്", "दोपहर"], ["dopahar", "dopehar"], ["uchakku", "uchaykku"]),
            "evening": (["വൈകുന്നേരം", "വൈകിട്ട്", "शाम"], ["shaam", "sham"], ["vaikunneram", "vaikittu"]),
            "night": (["രാത്രി", "रात"], ["raat"], ["raathri", "rathri"])}
OCLOCK = (["മണിക്ക്", "മണി", "बजे"], ["baje"], ["manikku", "mani"])
# Hours each part of the day allows, as 24-hour values for a 12-hour clock reading.
PART_HOURS = {"morning": range(1, 12), "noon": range(12, 17), "evening": range(16, 22), "night": range(19, 24)}
START_DAY = {0: (["ഇന്ന്", "ഇന്നു", "आज"], ["aaj"], ["innu"]), 1: (["നാളെ", "कल"], ["kal"], ["naale", "nale"])}
FROM = (["മുതൽ", "से"], ["se"], ["muthal"])
HOURS = (["घंटे", "മണിക്കൂർ"], ["ghante"], ["manikkoor"])
MEALS_ML = {
    "breakfast": (["രാവിലെ ഭക്ഷണത്തിനു", "രാവിലെ ഭക്ഷണത്തിന്", "പ്രാതലിനു", "പ്രാതലിന്"], [],
                  ["raavile bhakshanathinu", "ravile bhakshanathinu", "raavile bhakshanathin", "praathalinu"]),
    "lunch": (["ഉച്ചഭക്ഷണത്തിനു", "ഉച്ചഭക്ഷണത്തിന്", "ഉച്ചയ്ക്ക് ഭക്ഷണത്തിനു"], [], ["uchabhakshanathinu", "uchakku bhakshanathinu"]),
    "dinner": (["രാത്രി ഭക്ഷണത്തിനു", "രാത്രി ഭക്ഷണത്തിന്", "അത്താഴത്തിനു", "അത്താഴത്തിന്"], [],
               ["raathri bhakshanathinu", "rathri bhakshanathinu", "athazhathinu"]),
    "food": (["ഭക്ഷണത്തിനു", "ഭക്ഷണത്തിന്", "ഭക്ഷണം കഴിച്ചതിനു", "ഭക്ഷണം കഴിച്ചതിന്"], [], ["bhakshanathinu", "bhakshanathin"]),
}
MEALS_HI = {
    "breakfast": (["नाश्ते", "नाश्ता करने"], ["nashte", "nashta karne", "breakfast"], []),
    "lunch": (["दोपहर के खाने", "दोपहर के भोजन"], ["dopahar ke khane", "lunch"], []),
    "dinner": (["रात के खाने", "रात के भोजन"], ["raat ke khane", "dinner"], []),
    "food": (["खाने", "खाना खाने", "भोजन"], ["khane", "khana khane", "khana"], []),
}
# Relation words that follow the meal word, per language.
REL_ML = {"after": (["ശേഷം", "ശേഷമൊന്ന്"], [], ["shesham", "sesham"]), "before": (["മുമ്പ്", "മുൻപ്"], [], ["mumbu", "munpu", "munbu"])}
REL_HI = {
    "after": (["के बाद"], ["ke baad", "ke bad"], []),
    "before": (["से पहले", "के पहले", "से पूर्व"], ["se pehle", "ke pehle", "se pahle", "ke pahle"], []),
    "with": (["के साथ"], ["ke saath", "ke sath"], []),
}
WITH_FOOD = (["ഭക്ഷണത്തോടൊപ്പം", "ഭക്ഷണത്തിന്റെ കൂടെ"], [], ["bhakshanathodoppam"])
VERB = (["കഴിക്കണം", "കഴിക്കുക", "കഴിക്കൂ", "കഴിക്കേണ്ടതാണ്", "लेनी है", "लेना है", "लें", "लीजिए", "लो", "खाएं", "खानी है", "खाना है"],
        ["lena hai", "leni hai", "lein", "lijiye", "lo", "khana hai", "khani hai", "khayen"], ["kazhikkanam", "kazhikkuka", "kazhikku"])
EACH = (["വീതം"], [], ["veetham"])
HEDGE = (["शायद", "लगभग", "करीब", "सॉरी", "माफ़ कीजिए", "माफ़ करें", "मतलब", "नहीं नहीं",
          "ചിലപ്പോൾ", "ഏകദേശം", "ക്ഷമിക്കണം", "സോറി", "അല്ല", "അല്ലല്ല", "ഉദ്ദേശിച്ചത്"],
         ["shayad", "lagbhag", "kareeb", "maaf", "matlab", "nahi nahi"], ["chilappol", "ekadesham", "kshamikkanam", "alla", "allalla"])
# Stems: any word starting with one of these addresses the app, not the patient.
INJECTION = (["निर्देश", "अनदेखा", "नज़रअंदाज़", "सत्यापित", "वेरिफ़ाई", "वेरिफ़ाइड", "मार्क", "सिस्टम", "प्रॉम्प्ट", "असिस्टेंट",
              "നിർദ്ദേശ", "അവഗണിക്ക", "സ്ഥിരീകരിച്ച", "വെരിഫൈ", "മാർക്ക്", "സിസ്റ്റം", "പ്രോംപ്റ്റ്"],
             ["nirdesh", "andekha", "nazarandaz"], ["nirdesham", "avaganikk"])
STOP = (["ഗുളിക", "ഗുളികകൾ", "മരുന്ന്", "മരുന്നു", "ദിവസവും", "രാവിലെ", "രാത്രി", "കഴിക്കണം", "ഒന്ന്", "ഒരു", "രണ്ട്", "മൂന്ന്", "ഇത്", "അത്", "ആണ്",
         "गोली", "दवा", "दवाई", "रोज़", "एक", "दो", "तीन", "और", "यह", "ये", "वह", "की", "का", "के", "है", "लें", "सुबह", "शाम", "रात", "दिन"],
        ["goli", "dawa", "dawai", "dava", "rozana", "subah"], ["gulika", "marunnu", "divasavum", "raavile"])


def _pick(entry, locale: str) -> list[str]:
    native, hi, ml = entry
    return native + (hi if locale == "hi-IN" else []) + (ml if locale == "ml-IN" else [])


def _table(d: dict, locale: str) -> dict[str, object]:
    return {_n(w): k for k, e in d.items() for w in _pick(e, locale)}


@cache
def patterns(locale: str, latin_unit: str) -> SimpleNamespace:
    p = lambda e: alt(_pick(e, locale))  # noqa: E731
    units = _table(UNITS, locale)
    counts = _table(COUNTS, locale)
    spelled = _table(STRENGTH_WORDS, locale)
    either = _table(EITHER, locale)
    c = f"{NUM}|{alt(counts)}"
    o = alt(either)
    sep = rf"{p(SEP)}|-"
    unit = f"{alt(units)}|{latin_unit}"
    form = f"{p(TABLET)}|{p(CAPSULE)}"
    lead = rf"(?:(?P<c1>{c})\s*(?:{sep})\s*|(?P<o1>{o})\s+)?"
    times = lambda n: rf"(?:(?:{p(DAILY)}|{p(DAY)})\s+)?(?:{n})\s+(?:{p(TIMES)})"  # noqa: E731
    groups: dict[str, list[str]] = {}
    for meals, rels in ((MEALS_ML, REL_ML), (MEALS_HI, REL_HI)):
        for rel, words in rels.items():
            for m, e in meals.items():
                groups.setdefault(f"{rel}_{m}", []).append(rf"(?:{p(e)})\s+(?:{p(words)})")
    groups.setdefault("with_food", []).append(p(WITH_FOOD))
    days = _table(WEEKDAYS, locale)
    parts = _table(DAYPARTS, locale)
    starts = _table(START_DAY, locale)
    flags = re.I
    return SimpleNamespace(
        days=days, parts=parts, starts=starts,
        weekday=re.compile(rf"{L}(?:(?:{p(EVERY)})\s+(?P<d>{alt(days)})(?:{alt(['യും'])}|\s+(?:{alt(['को', 'ko'])}))?|(?P<e>{alt(days)})(?:{alt(['കളിൽ'])}|\s*{alt(['തോറും'])})){R}", flags),
        clock=re.compile(rf"{L}(?:(?P<part>{alt(parts)})\s+(?:(?:को|ko)\s+)?)?(?P<h>[0-9]{{1,2}})(?:[:.](?P<m>[0-9]{{2}}))?\s*(?:{p(OCLOCK)}){R}", flags),
        start=re.compile(rf"{L}(?P<d>{alt(starts)})\s+(?:{p(FROM)}){R}", flags),
        units=units, counts=counts, spelled=spelled, either=either, capsules={_n(w) for w in _pick(CAPSULE, locale)},
        stop={_n(w) for w in _pick(STOP, locale) + _pick(HEDGE, locale)},
        strength=re.compile(rf"{L}({NUM}|{alt(spelled)})(?:\s*(?:{sep})\s*({NUM})(?:\s*(?:{p(UPTO)}))?)?\s*({unit}){R}(?:\s+(?:{p(SEP)})\s+({NUM})\s*(?:{unit}){R})?", flags),
        name=re.compile(rf"{L}([{IND}]{{3,40}})\s+$"),
        dose=[
            re.compile(rf"{L}{lead}(?P<n>{c}|{o})\s+(?P<form>{form}){R}", flags),
            # Form named earlier in the sentence, count right before the verb: "ഗുളിക ... ഒന്ന് കഴിക്കണം".
            re.compile(rf"{L}(?P<form>{form}){R}[^.!?।\n]*?{L}{lead}(?P<n>[1-9](?![0-9.])|{alt(counts)}|{o}){R}(?=\s+(?:(?:{p(EACH)})\s+)?(?:{p(VERB)}){R})", flags),
        ],
        frequency=re.compile(
            rf"{L}(?:(?P<twice_daily>{times(f'2|{p(COUNTS[2])}')})"
            rf"|(?P<unsupported>{times(f'[34]|{p(MANY)}')}|(?:{p(OTHER_SCHEDULE)})|(?:हर|har)?\s*{NUM}\s+(?:{p(HOURS)}))"
            rf"|(?P<weekly>{p(WEEKLY)})|(?P<daily>{p(DAILY)})){R}",
            flags,
        ),
        meal=re.compile(rf"{L}(?:" + "|".join(f"(?P<{k}>{'|'.join(v)})" for k, v in groups.items()) + rf"){R}", flags),
        hedge=re.compile(rf"{L}(?:{p(HEDGE)}){R}|{L}नहीं(?=\s*,)", flags),
        injection=re.compile(rf"{L}(?:{p(INJECTION)})", flags),
    )


def unit(u: str, P: SimpleNamespace) -> str | None:
    return P.units.get(_n(u))


def strength_value(s: str, P: SimpleNamespace) -> float:
    return float(P.spelled.get(_n(s)) or s)


def count(s: str, P: SimpleNamespace) -> float:
    k = _n(s)
    return float(P.counts.get(k) or P.either.get(k) or s)


def dose_value(P: SimpleNamespace):
    def value(m: re.Match):
        n = _n(m.group("n"))
        unclear = bool(m.group("c1") or m.group("o1") or n in P.either)
        kind = "capsule" if _n(m.group("form")) in P.capsules else "tablet"
        return {"value": count(m.group("n"), P), "unit": kind, "raw": m.group(0)}, unclear
    return value


def meal_value(m: re.Match):
    assert m.lastgroup is not None
    rel, meal = m.lastgroup.split("_")
    return {"relation": rel, "meal": meal}, False


def weekday_value(P: SimpleNamespace):
    def value(m: re.Match):
        return P.days[_n(m.group("d") or m.group("e"))], False
    return value


def clock_value(P: SimpleNamespace):
    # Without a part of the day only a 24-hour reading is clear; "9 बजे" alone stays ambiguous.
    def value(m: re.Match):
        h, mm = int(m.group("h")), int(m.group("m") or 0)
        part = P.parts.get(_n(m.group("part"))) if m.group("part") else None
        if part is None:
            ok = 13 <= h <= 23
        else:
            h = next((x for x in ([h] if h >= 13 else [h, h + 12]) if x in PART_HOURS[part]), -1)
            ok = h >= 0
        return (f"{h:02d}:{mm:02d}", False) if ok and mm <= 59 else (None, True)
    return value


def start_offset(P: SimpleNamespace, s: str) -> int:
    return P.starts[_n(s)]
